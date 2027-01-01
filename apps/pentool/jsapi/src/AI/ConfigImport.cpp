#include "ConfigImport.hpp"
#include "Profile.hpp"
#include <fcntl.h>
#include <sys/stat.h>
#include <unistd.h>
#include <stdexcept>
#include <nlohmann/json.hpp>

namespace {
std::string readConfig(const std::string &file) {
    int fd = open(file.c_str(), O_RDONLY | O_NONBLOCK | O_NOFOLLOW | O_CLOEXEC);
    if (fd < 0) throw std::runtime_error("Missing config");
    struct stat st{};
    if (fstat(fd, &st) || !S_ISREG(st.st_mode) || st.st_size <= 0 || st.st_size > 32768) {
        close(fd);
        throw std::runtime_error("Invalid config size");
    }
    std::string data(st.st_size, '\0');
    auto count = read(fd, data.data(), data.size());
    close(fd);
    if (count != st.st_size) throw std::runtime_error("Incomplete config");
    return data;
}
}

std::string ConfigImport::preview(bool computer) {
    *this = {};
    source = computer ? "/tmp/pentool-ai.json" : "/userdisk/Favorite/pentool-ai.json";
    original = readConfig(source);
    if (computer && unlink(source.c_str())) throw std::runtime_error("Cannot clear temporary file");
    if (computer) source.clear();
    auto config = nlohmann::json::parse(original);
    profile = config.value("profile", "default");
    endpoint = config.value("baseUrl", Profiles::endpoint(profile));
    token = config.value("apiKey", "");
    if (endpoint.empty() || (config.contains("apiKey") && token.empty()) || token.size() > 4096 || token == "YOUR_API_KEY")
        throw std::runtime_error("Invalid config");
    for (unsigned char c : token)
        if (c < 33 || c > 126) throw std::runtime_error("Invalid key");
    if (endpoint.back() != '/') endpoint += '/';
    config["profile"] = profile;
    if (!config.contains("modelName")) config["modelName"] = Profiles::initial(profile);
    Profiles::validate(profile, endpoint, config.at("modelName").get<std::string>());
    config["withKey"] = !token.empty();
    config.erase("apiKey");
    config["baseUrl"] = endpoint;
    return config.dump();
}

const std::string &ConfigImport::keyFor(const std::string &url, const std::string &id) const {
    if (id != profile || url != endpoint || token.empty()) throw std::runtime_error("Invalid preview");
    return token;
}

bool ConfigImport::finish() {
    bool cleaned = source.empty();
    if (!cleaned) {
        try { cleaned = readConfig(source) == original && unlink(source.c_str()) == 0; }
        catch (...) { cleaned = false; }
    }
    *this = {};
    return cleaned;
}
