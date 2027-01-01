#pragma once
#include <string>

namespace KeyStore {
    bool encrypted(const std::string &value);
    std::string seal(const std::string &secret, const std::string &endpoint);
    std::string openKey(const std::string &value, const std::string &endpoint);
}
