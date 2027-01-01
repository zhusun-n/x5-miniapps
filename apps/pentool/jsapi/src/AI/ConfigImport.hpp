#pragma once
#include <string>

// A preview never exposes the token to the UI. Only the confirmed endpoint may use it.
class ConfigImport {
    std::string source, endpoint, profile, token, original;
public:
    std::string preview(bool computer);
    const std::string &keyFor(const std::string &url, const std::string &id) const;
    bool finish();
};
