using System.IO;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;

namespace AuraTerm.Services;

public class VaultMeta
{
    public bool MasterPasswordEnabled { get; set; }
    public string SaltBase64 { get; set; } = string.Empty;
    public string VerifierEncrypted { get; set; } = string.Empty;
}

/// <summary>
/// Portable AES-256-GCM encryption service that works across PCs without machine-bound DPAPI.
/// By default uses a portable vault key file stored in data/.vault.key.
/// Optionally supports locking the vault with a user Master Password (PBKDF2-SHA256).
/// </summary>
public class PortableCryptoService
{
    private const string Prefix = "enc:v1:";
    private const string VerifierPlain = "AURATERM_VAULT_OK_V1";
    private const int Pbkdf2Iterations = 210_000;

    private readonly string _dataDir;
    private readonly string _keyFilePath;
    private readonly string _metaFilePath;
    private byte[]? _activeKey;
    private VaultMeta _meta = new();

    public bool IsMasterPasswordEnabled => _meta.MasterPasswordEnabled;
    public bool IsUnlocked => _activeKey != null;

    public PortableCryptoService(string dataDir)
    {
        _dataDir = dataDir;
        Directory.CreateDirectory(_dataDir);
        _keyFilePath = Path.Combine(_dataDir, ".vault.key");
        _metaFilePath = Path.Combine(_dataDir, "vault.meta.json");
        Initialize();
    }

    private void Initialize()
    {
        if (File.Exists(_metaFilePath))
        {
            try
            {
                var json = File.ReadAllText(_metaFilePath);
                _meta = JsonSerializer.Deserialize<VaultMeta>(json) ?? new VaultMeta();
            }
            catch
            {
                _meta = new VaultMeta();
            }
        }

        if (!_meta.MasterPasswordEnabled)
        {
            if (File.Exists(_keyFilePath))
            {
                var raw = File.ReadAllText(_keyFilePath).Trim();
                _activeKey = Convert.FromBase64String(raw);
            }
            else
            {
                _activeKey = RandomNumberGenerator.GetBytes(32);
                File.WriteAllText(_keyFilePath, Convert.ToBase64String(_activeKey));
            }
        }
    }

    public bool UnlockWithMasterPassword(string masterPassword)
    {
        if (!_meta.MasterPasswordEnabled)
            return true;

        try
        {
            var salt = Convert.FromBase64String(_meta.SaltBase64);
            var candidateKey = DeriveKey(masterPassword, salt);
            var decrypted = DecryptWithKey(_meta.VerifierEncrypted, candidateKey);
            if (decrypted == VerifierPlain)
            {
                _activeKey = candidateKey;
                return true;
            }
        }
        catch
        {
            // Invalid password
        }

        return false;
    }

    public byte[] GetActiveKeyOrThrow()
    {
        if (_activeKey == null)
            throw new InvalidOperationException("Хранилище заблокировано мастер-паролем.");
        return _activeKey;
    }

    public string Encrypt(string plaintext)
    {
        if (string.IsNullOrEmpty(plaintext))
            return string.Empty;
        if (plaintext.StartsWith(Prefix, StringComparison.Ordinal))
            return plaintext;

        return EncryptWithKey(plaintext, GetActiveKeyOrThrow());
    }

    public string Decrypt(string ciphertext)
    {
        if (string.IsNullOrEmpty(ciphertext))
            return string.Empty;
        if (!ciphertext.StartsWith(Prefix, StringComparison.Ordinal))
            return ciphertext;

        try
        {
            return DecryptWithKey(ciphertext, GetActiveKeyOrThrow());
        }
        catch
        {
            return string.Empty;
        }
    }

    public void EnableMasterPassword(string newMasterPassword, Action<Func<string, string>> reencryptCallback)
    {
        if (string.IsNullOrWhiteSpace(newMasterPassword))
            throw new ArgumentException("Мастер-пароль не может быть пустым.");

        var oldKey = GetActiveKeyOrThrow();
        var salt = RandomNumberGenerator.GetBytes(16);
        var newKey = DeriveKey(newMasterPassword, salt);

        reencryptCallback(enc =>
        {
            if (string.IsNullOrEmpty(enc)) return string.Empty;
            var plain = enc.StartsWith(Prefix, StringComparison.Ordinal)
                ? DecryptWithKey(enc, oldKey)
                : enc;
            return EncryptWithKey(plain, newKey);
        });

        _activeKey = newKey;
        _meta = new VaultMeta
        {
            MasterPasswordEnabled = true,
            SaltBase64 = Convert.ToBase64String(salt),
            VerifierEncrypted = EncryptWithKey(VerifierPlain, newKey)
        };
        SaveMeta();

        if (File.Exists(_keyFilePath))
            File.Delete(_keyFilePath);
    }

    public void DisableMasterPassword(Action<Func<string, string>> reencryptCallback)
    {
        var oldKey = GetActiveKeyOrThrow();
        var newKey = RandomNumberGenerator.GetBytes(32);

        reencryptCallback(enc =>
        {
            if (string.IsNullOrEmpty(enc)) return string.Empty;
            var plain = enc.StartsWith(Prefix, StringComparison.Ordinal)
                ? DecryptWithKey(enc, oldKey)
                : enc;
            return EncryptWithKey(plain, newKey);
        });

        _activeKey = newKey;
        File.WriteAllText(_keyFilePath, Convert.ToBase64String(newKey));
        _meta = new VaultMeta { MasterPasswordEnabled = false };
        SaveMeta();
    }

    private void SaveMeta()
    {
        var json = JsonSerializer.Serialize(_meta, new JsonSerializerOptions { WriteIndented = true });
        File.WriteAllText(_metaFilePath, json);
    }

    private static byte[] DeriveKey(string password, byte[] salt)
    {
        return Rfc2898DeriveBytes.Pbkdf2(
            Encoding.UTF8.GetBytes(password),
            salt,
            Pbkdf2Iterations,
            HashAlgorithmName.SHA256,
            32);
    }

    private static string EncryptWithKey(string plaintext, byte[] key)
    {
        var plainBytes = Encoding.UTF8.GetBytes(plaintext);
        var nonce = RandomNumberGenerator.GetBytes(12);
        var cipherBytes = new byte[plainBytes.Length];
        var tag = new byte[16];

        using var aes = new AesGcm(key, 16);
        aes.Encrypt(nonce, plainBytes, cipherBytes, tag);

        var combined = new byte[nonce.Length + tag.Length + cipherBytes.Length];
        Buffer.BlockCopy(nonce, 0, combined, 0, nonce.Length);
        Buffer.BlockCopy(tag, 0, combined, nonce.Length, tag.Length);
        Buffer.BlockCopy(cipherBytes, 0, combined, nonce.Length + tag.Length, cipherBytes.Length);

        return Prefix + Convert.ToBase64String(combined);
    }

    private static string DecryptWithKey(string value, byte[] key)
    {
        var b64 = value[Prefix.Length..];
        var combined = Convert.FromBase64String(b64);
        if (combined.Length < 28)
            throw new CryptographicException("Invalid payload.");

        var nonce = combined.AsSpan(0, 12);
        var tag = combined.AsSpan(12, 16);
        var cipher = combined.AsSpan(28);
        var plain = new byte[cipher.Length];

        using var aes = new AesGcm(key, 16);
        aes.Decrypt(nonce, cipher, tag, plain);

        return Encoding.UTF8.GetString(plain);
    }
}
