// Copyright (C) 2025 Langning Chen
//
// This file is part of miniapp.
//
// miniapp is free software: you can redistribute it and/or modify
// it under the terms of the GNU General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.
//
// miniapp is distributed in the hope that it will be useful,
// but WITHOUT ANY WARRANTY; without even the implied warranty of
// MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
// GNU General Public License for more details.
//
// You should have received a copy of the GNU General Public License
// along with miniapp.  If not, see <https://www.gnu.org/licenses/>.

#pragma once

#include <string>
#include <vector>
#include <functional>
#include <memory>
#include <unordered_map>
#include <mutex>
#include <shared_mutex>
#include <nlohmann/json.hpp>
#include "Fetch.hpp"
#include "ConversationInfo.hpp"
#include "AICallback.hpp"
#include "ConversationInfo.hpp"
#include "ConversationManager.hpp"
#include "SettingsResponse.hpp"

class AI
{
private:
    ConversationManager conversationManager;
    std::string profile;
    bool keyUnavailable = false;
    SettingsResponse readProfile(const std::string &id, std::string &key);
    std::string apiKey, baseUrl = "https://api.deepseek.com/";
    std::string model = "deepseek-flash";
    int maxTokens = 1000;
    double temperature = 0.7;
    double topP = 1.0;
    const std::string defaultPrompt = "你是词典笔上的学习助手。默认用简体中文，按用户要求切换语言。先给直接答案，再用短句解释关键依据。查词给出词性、常用释义和一条双语例句；翻译先给自然译文；解题说明关键步骤和易错点。遇到扫描错字或条件缺失，指出疑点并只追问必要信息。看不清或不确定时如实说明。适合横屏阅读，使用纯文本短段落，避免表格、Markdown 和表情。";

    std::string systemPrompt;
    std::unordered_map<std::string, std::unique_ptr<ConversationNode>> nodeMap;
    std::string currentNodeId, rootNodeId;
    std::string conversationId;

    mutable std::shared_mutex stateMutex;
    mutable std::mutex settingsMutex;
    mutable std::mutex conversationMutex;

    std::shared_ptr<std::atomic<bool>> currentRequestCancelled;
    std::mutex requestCancelMutex;

    ConversationNode *findNode(const std::string &nodeId);
    std::vector<ConversationNode> getPathFromRoot(const std::string &nodeId);

    void saveConversation();

public:
    AI();

    void addNode(ConversationNode::ROLE role, std::string content);
    bool deleteNode(const std::string &nodeId);
    bool switchNode(const std::string &nodeId);

    std::vector<std::string> getChildren(const std::string &nodeId);
    std::vector<ConversationNode> getCurrentPath();
    std::string getCurrentNodeId() const;
    std::string getRootNodeId() const;
    std::string getConversationId() const;

    std::vector<ConversationInfo> getConversationList();
    void createConversation(const std::string &title);
    void loadConversation(const std::string &conversationId);
    void deleteConversation(const std::string &conversationId);
    void updateConversationTitle(const std::string &conversationId, const std::string &title);

    void setSettings(const std::string &apiKey, const std::string &baseUrl,
                     const std::string &model, int maxTokens,
                     double temperature, double topP, std::string systemPrompt, bool keepKey, const std::string &id);
    SettingsResponse getSettings(const std::string &id = "");
    std::string sessionInfo();

    std::string generateResponse(AIStreamCallback streamCallback);
    void stopGeneration();
    std::vector<std::string> getModels();
    std::string getUserBalance();
};
