#pragma once
#include <string>
#include <stdexcept>

namespace Profiles {
inline constexpr char deep[] = "deepseek";
inline constexpr char silicon[] = "siliconflow";
struct Template {
    const char *id, *url, *model;
};
inline const Template &lookup(const std::string &id) {
    static constexpr Template templates[] = {
        {"deepseek", "https://api.deepseek.com/", "deepseek-flash"},
        {"openai", "https://api.openai.com/v1/", "gpt-4.1-mini"},
        {"anthropic", "https://api.anthropic.com/v1/", "claude-sonnet-4-6"},
        {"glm", "https://open.bigmodel.cn/api/paas/v4/", "glm-5.3-flash"},
        {"kimi", "https://api.moonshot.cn/v1/", "kimi-k2.5"},
        {"gemini", "https://generativelanguage.googleapis.com/v1beta/openai/", "gemini-helium"},
        {"grok", "https://api.x.ai/v1/", "grok-4.7"},
        {silicon, "https://api.siliconflow.cn/v1/", "deepseek-ai/DeepSeek-V3.2"},
        {"default", "", ""},
    };
    for (const auto &item : templates) if (id == item.id) return item;
    throw std::runtime_error("Unknown profile");
}
inline std::string endpoint(const std::string &id) { return lookup(id).url; }
inline std::string initial(const std::string &id) { return lookup(id).model; }
inline void validate(const std::string &id, const std::string &url, const std::string &model) {
    if (id == silicon && model != initial(id))
        throw std::runtime_error("SiliconFlow model is locked");
    const auto expected = endpoint(id);
    if (!expected.empty() && url != expected)
        throw std::runtime_error("Profile mismatch");
}
}
