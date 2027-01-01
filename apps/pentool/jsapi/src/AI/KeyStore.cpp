#include "KeyStore.hpp"
#include <openssl/evp.h>
#include <openssl/rand.h>
#include <fcntl.h>
#include <sys/stat.h>
#include <unistd.h>
#include <memory>
#include <stdexcept>

namespace {
#ifndef PENTOOL_KEY_FILE
#define PENTOOL_KEY_FILE "/userdata/.pentool-ai.key"
#endif
constexpr char prefix[] = "pt:gcm:1:";
constexpr size_t nonceLen = 12, tagLen = 16;
void check(bool ok) {
    if (!ok) throw std::runtime_error("Key storage unavailable");
}

struct DeviceKey {
    unsigned char bytes[32]{};
    ~DeviceKey() { OPENSSL_cleanse(bytes, sizeof bytes); }
    void load(bool create) {
        int fd = open(PENTOOL_KEY_FILE, O_RDONLY | O_NOFOLLOW | O_NONBLOCK | O_CLOEXEC);
        if (fd < 0 && errno == ENOENT && create) {
            check(RAND_bytes(bytes, sizeof bytes) == 1);
            fd = open(PENTOOL_KEY_FILE, O_WRONLY | O_CREAT | O_EXCL | O_NOFOLLOW | O_CLOEXEC, 0600);
            check(fd >= 0);
            bool ok = write(fd, bytes, sizeof bytes) == sizeof bytes && fsync(fd) == 0;
            close(fd);
            if (!ok) unlink(PENTOOL_KEY_FILE);
            check(ok);
            return;
        }
        check(fd >= 0);
        struct stat st{};
        bool ok = fstat(fd, &st) == 0 && S_ISREG(st.st_mode) && st.st_uid == geteuid()
            && !(st.st_mode & 0077) && st.st_nlink == 1 && st.st_size == sizeof bytes
            && read(fd, bytes, sizeof bytes) == sizeof bytes;
        close(fd);
        check(ok);
    }
};

// Store nonce | ciphertext | authentication tag. Bind each key to its HTTPS base URL.
std::string cryptKey(bool encrypt, std::string input, const std::string &endpoint) {
    DeviceKey key;
    key.load(encrypt);
    std::unique_ptr<EVP_CIPHER_CTX, decltype(&EVP_CIPHER_CTX_free)> ctx(EVP_CIPHER_CTX_new(), EVP_CIPHER_CTX_free);
    check(ctx != nullptr);
    if (encrypt) {
        input.insert(0, nonceLen, '\0');
        input.append(tagLen, '\0');
        check(RAND_bytes(reinterpret_cast<unsigned char *>(input.data()), nonceLen) == 1);
    }
    check(input.size() > nonceLen + tagLen && input.size() <= 8192);
    auto nonce = reinterpret_cast<unsigned char *>(input.data());
    auto body = nonce + nonceLen;
    int size = input.size() - nonceLen - tagLen;
    int n = 0;
    auto c = ctx.get();
    check(EVP_CipherInit_ex(c, EVP_aes_256_gcm(), nullptr, key.bytes, nonce, encrypt) == 1);
    check(EVP_CipherUpdate(c, nullptr, &n, reinterpret_cast<const unsigned char *>(endpoint.data()), endpoint.size()) == 1);
    check(EVP_CipherUpdate(c, body, &n, body, size) == 1 && n == size);
    if (!encrypt) check(EVP_CIPHER_CTX_ctrl(c, EVP_CTRL_GCM_SET_TAG, tagLen, body + size) == 1);
    check(EVP_CipherFinal_ex(c, body + size, &n) == 1 && n == 0);
    if (!encrypt) return input.substr(nonceLen, size);
    check(EVP_CIPHER_CTX_ctrl(c, EVP_CTRL_GCM_GET_TAG, tagLen, body + size) == 1);
    return input;
}
}

bool KeyStore::encrypted(const std::string &value) { return value.rfind(prefix, 0) == 0; }
std::string KeyStore::seal(const std::string &secret, const std::string &endpoint) {
    if (secret.empty()) return {};
    auto raw = cryptKey(true, secret, endpoint);
    std::string encoded(4 * ((raw.size() + 2) / 3) + 1, '\0');
    int n = EVP_EncodeBlock(reinterpret_cast<unsigned char *>(encoded.data()),
                            reinterpret_cast<const unsigned char *>(raw.data()), raw.size());
    check(n > 0);
    return prefix + encoded.substr(0, n);
}
std::string KeyStore::openKey(const std::string &value, const std::string &endpoint) {
    if (value.empty()) return {};
    check(encrypted(value));
    auto encoded = value.substr(sizeof(prefix) - 1);
    check(!encoded.empty() && encoded.size() <= 11000 && encoded.size() % 4 == 0);
    std::string raw(encoded.size(), '\0');
    int n = EVP_DecodeBlock(reinterpret_cast<unsigned char *>(raw.data()),
                            reinterpret_cast<const unsigned char *>(encoded.data()), encoded.size());
    check(n > 0);
    if (encoded.back() == '=') --n;
    if (encoded[encoded.size() - 2] == '=') --n;
    raw.resize(n);
    return cryptKey(false, raw, endpoint);
}
