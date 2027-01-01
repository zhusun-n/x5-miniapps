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

#include "AI.hpp"
#include "strUtils.hpp"
#include <Exceptions/NetworkError.hpp>
#include <iostream>
#include <sstream>
#include <regex>
#include <chrono>

#include "Profile.hpp"

SettingsResponse AI::readProfile(const std::string &id, std::string &key) {
    SettingsResponse s(false, false, Profiles::endpoint(id), Profiles::initial(id), 1000, 0.7, 1.0, defaultPrompt);
    s.profile = id;
    conversationManager.loadApiSettings(id, s.keyUnavailable, key, s.baseUrl, s.modelName, s.maxTokens,
                                        s.temperature, s.topP, s.systemPrompt);
    if (s.systemPrompt == "你是一个有用的助手。请尽力回答问题。请不要使用任何 Markdown 语法或者表情符号等特殊字符来格式化回答。")
        s.systemPrompt = defaultPrompt;
    Profiles::validate(id, s.baseUrl, s.modelName);
    s.hasApiKey = !key.empty();
    return s;
}

AI::AI()
{
    profile = conversationManager.meta("activeProfile");
    if (profile.empty()) profile = "default";
    auto s = readProfile(profile, apiKey);
    if (profile == "default" && s.baseUrl.empty() && s.modelName.empty()) {
        profile = Profiles::deep;
        s = readProfile(profile, apiKey);
    }
    baseUrl = s.baseUrl;
    model = s.modelName;
    keyUnavailable = s.keyUnavailable;
    maxTokens = s.maxTokens;
    topP = s.topP;
    temperature = s.temperature;
    systemPrompt = s.systemPrompt;
    auto conversationsResponse = conversationManager.getConversationList();
    if (conversationsResponse.empty())
    {
        conversationManager.createConversation("默认对话", conversationId);

        std::unique_lock<std::shared_mutex> stateLock(stateMutex);
        currentNodeId = rootNodeId = strUtils::randomId();
        nodeMap[currentNodeId] = std::make_unique<ConversationNode>(
            currentNodeId, ConversationNode::ROLE_SYSTEM, systemPrompt, "");
        stateLock.unlock();
        saveConversation();
    }
    else
    {
        conversationId = conversationsResponse[0].id;
        auto active = conversationManager.meta("activeConversation");
        for (const auto &entry : conversationsResponse) if (entry.id == active) conversationId = active;
        std::unique_lock<std::shared_mutex> stateLock(stateMutex);
        conversationManager.loadConversation(conversationId, nodeMap, rootNodeId, currentNodeId);
    }
}

ConversationNode *AI::findNode(const std::string &nodeId)
{
    auto it = nodeMap.find(nodeId);
    return (it != nodeMap.end()) ? it->second.get() : nullptr;
}

std::vector<ConversationNode> AI::getPathFromRoot(const std::string &nodeId)
{
    std::vector<ConversationNode> path;
    std::string currentId = nodeId;
    while (!currentId.empty())
    {
        ConversationNode *node = findNode(currentId);
        if (!node)
            break;
        path.push_back(*node);
        currentId = node->parentId;
    }
    std::reverse(path.begin(), path.end());
    return path;
}

void AI::addNode(ConversationNode::ROLE role, std::string content)
{
    std::unique_lock<std::shared_mutex> stateLock(stateMutex);
    std::string nodeId = strUtils::randomId();
    ConversationNode *parent = findNode(currentNodeId);
    if (parent)
        parent->childIds.push_back(nodeId);
    nodeMap[nodeId] = std::make_unique<ConversationNode>(nodeId, role, content, currentNodeId);
    currentNodeId = nodeId;
    stateLock.unlock();
    saveConversation();
}

bool AI::deleteNode(const std::string &nodeId)
{
    std::unique_lock<std::shared_mutex> stateLock(stateMutex);
    ConversationNode *node = findNode(nodeId);
    if (!node)
        return false;
    ConversationNode *parent = findNode(node->parentId);
    if (parent)
    {
        auto it = std::find(parent->childIds.begin(), parent->childIds.end(), nodeId);
        if (it != parent->childIds.end())
            parent->childIds.erase(it);
    }
    if (currentNodeId == nodeId) currentNodeId = node->parentId;
    nodeMap.erase(nodeId);
    stateLock.unlock();
    saveConversation();
    return true;
}

bool AI::switchNode(const std::string &nodeId)
{
    std::unique_lock<std::shared_mutex> stateLock(stateMutex);
    ConversationNode *node = findNode(nodeId);
    if (node)
    {
        currentNodeId = nodeId;
        conversationManager.put("cursor:" + conversationId, currentNodeId);
        return true;
    }
    return false;
}

std::vector<std::string> AI::getChildren(const std::string &nodeId)
{
    std::shared_lock<std::shared_mutex> stateLock(stateMutex);
    ConversationNode *node = findNode(nodeId);
    if (node)
        return node->childIds;
    return {};
}

std::vector<ConversationNode> AI::getCurrentPath()
{
    std::shared_lock<std::shared_mutex> stateLock(stateMutex);
    return getPathFromRoot(currentNodeId);
}
std::string AI::getCurrentNodeId() const
{
    std::shared_lock<std::shared_mutex> stateLock(stateMutex);
    return currentNodeId;
}
std::string AI::getRootNodeId() const
{
    std::shared_lock<std::shared_mutex> stateLock(stateMutex);
    return rootNodeId;
}
std::string AI::getConversationId() const
{
    std::shared_lock<std::shared_mutex> stateLock(stateMutex);
    return conversationId;
}

void AI::saveConversation()
{
    std::shared_lock<std::shared_mutex> stateLock(stateMutex);
    if (!conversationId.empty())
    {
        conversationManager.saveConversation(conversationId, nodeMap);
        conversationManager.put("cursor:" + conversationId, currentNodeId);
        conversationManager.put("activeConversation", conversationId);
    }
}

std::vector<ConversationInfo> AI::getConversationList()
{
    std::lock_guard<std::mutex> conversationLock(conversationMutex);
    return conversationManager.getConversationList();
}

void AI::createConversation(const std::string &title)
{
    std::lock_guard<std::mutex> conversationLock(conversationMutex);
    std::string newConversationId;
    conversationManager.createConversation(title, newConversationId);

    {
        std::unique_lock<std::shared_mutex> stateLock(stateMutex);
        conversationId = newConversationId;
        nodeMap.clear();

        std::lock_guard<std::mutex> settingsLock(settingsMutex);
        currentNodeId = rootNodeId = strUtils::randomId();
        nodeMap[currentNodeId] = std::make_unique<ConversationNode>(
            currentNodeId, ConversationNode::ROLE_SYSTEM, systemPrompt, "");
    }
    saveConversation();
}

void AI::loadConversation(const std::string &conversationId)
{
    std::lock_guard<std::mutex> conversationLock(conversationMutex);
    std::unique_lock<std::shared_mutex> stateLock(stateMutex);
    decltype(nodeMap) loaded;
    std::string root, leaf;
    conversationManager.loadConversation(conversationId, loaded, root, leaf);
    nodeMap.swap(loaded);
    rootNodeId = root;
    currentNodeId = leaf;
    this->conversationId = conversationId;
    conversationManager.put("activeConversation", conversationId);
}

void AI::deleteConversation(const std::string &conversationId)
{
    if (conversationId.empty())
        return;

    std::unique_lock<std::mutex> conversationLock(conversationMutex);
    conversationManager.deleteConversation(conversationId);

    std::unique_lock<std::shared_mutex> stateLock(stateMutex);
    if (this->conversationId == conversationId)
    {
        auto conversations = conversationManager.getConversationList();
        if (!conversations.empty())
        {
            this->conversationId = conversations[0].id;
            conversationManager.put("activeConversation", this->conversationId);
            conversationManager.loadConversation(this->conversationId, nodeMap, rootNodeId, currentNodeId);
        }
        else
        {
            this->conversationId.clear();
            nodeMap.clear();
            conversationLock.unlock();
            stateLock.unlock();
            createConversation("默认对话");
        }
    }
}

void AI::updateConversationTitle(const std::string &conversationId, const std::string &title)
{
    std::lock_guard<std::mutex> conversationLock(conversationMutex);
    conversationManager.updateConversationTitle(conversationId, title);
    conversationManager.put("manual:" + conversationId, "1");
}

void AI::setSettings(const std::string &apiKey, const std::string &baseUrl,
                     const std::string &model, int maxTokens,
                     double temperature, double topP, std::string systemPrompt, bool keepKey, const std::string &id)
{
    std::lock_guard<std::mutex> settingsLock(settingsMutex);
    Profiles::validate(id, baseUrl, model);
    std::string secret = apiKey;
    if (keepKey) {
        auto existing = readProfile(id, secret);
        if (existing.keyUnavailable || (!secret.empty() && baseUrl != existing.baseUrl))
            throw std::runtime_error("Re-enter key for this endpoint");
    }
    if (baseUrl.size() > 512 || !std::regex_match(baseUrl, std::regex(R"(^https://[A-Za-z0-9.-]+(:[0-9]{1,5})?/[A-Za-z0-9._~/-]*$)"))
        || baseUrl.back() != '/' || secret.size() > 4096 || secret.find_first_of("\r\n") != std::string::npos
        || (model.empty() && id != "default") || model.size() > 256 || maxTokens < 1 || maxTokens > 1048576
        || !(temperature >= 0 && temperature <= 1 && topP >= 0 && topP <= 1) || systemPrompt.size() > 16384)
        throw std::runtime_error("Invalid AI settings");
    conversationManager.saveApiSettings(id, secret, baseUrl, model, maxTokens, temperature, topP, systemPrompt);
    conversationManager.put("activeProfile", id);
    keyUnavailable = false;
    profile = id;
    this->apiKey = secret, this->baseUrl = baseUrl;
    this->model = model, this->maxTokens = maxTokens;
    this->temperature = temperature, this->topP = topP, this->systemPrompt = systemPrompt;
}
SettingsResponse AI::getSettings(const std::string &id)
{
    std::lock_guard<std::mutex> lock(settingsMutex);
    std::string ignored;
    return readProfile(id.empty() ? profile : id, ignored);
}

std::string AI::sessionInfo() {
    std::shared_lock<std::shared_mutex> lock(stateMutex);
    auto stats = nlohmann::json::parse(conversationManager.meta("stats:" + conversationId), nullptr, false);
    if (!stats.is_object()) stats = nlohmann::json::object();
    for (const auto &entry : conversationManager.getConversationList())
        if (entry.id == conversationId) stats["title"] = entry.title;
    return stats.dump();
}
