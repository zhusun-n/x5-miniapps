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

#include "JSAI.hpp"
#include <iostream>

JSAI::JSAI() : AIObject(nullptr) {}

JSAI::~JSAI() {}

void JSAI::initialize(JQFunctionInfo &info)
{
    try
    {
        ASSERT(info.Length() == 0);
        std::lock_guard<std::mutex> lock(aiObjectMutex);
        AIObject = std::make_shared<AI>();
        info.GetReturnValue().Set(true);
    }
    catch (const std::exception &e)
    {
        info.GetReturnValue().ThrowInternalError(e.what());
    }
}
void JSAI::getCurrentPath(JQFunctionInfo &info)
{
    try
    {
        auto ai = getAIObject();
        ASSERT(ai != nullptr);
        ASSERT(info.Length() == 0);
        std::vector<ConversationNode> path = ai->getCurrentPath();
        Bson::array result;
        for (const auto &msg : path)
        {
            Bson::object msgObj = {
                {"id", msg.id},
                {"role", msg.role},
                {"stopReason", msg.stopReason},
                {"content", msg.content},
                {"parentId", msg.parentId},
                {"timestamp", std::to_string(msg.timestamp)}};
            Bson::array childIds;
            for (const auto &childId : msg.childIds)
                childIds.push_back(childId);
            msgObj["childIds"] = childIds;
            result.push_back(msgObj);
        }
        info.GetReturnValue().Set(result);
    }
    catch (const std::exception &e)
    {
        info.GetReturnValue().ThrowInternalError(e.what());
    }
}
void JSAI::getChildNodes(JQFunctionInfo &info)
{
    try
    {
        auto ai = getAIObject();
        ASSERT(ai != nullptr);
        ASSERT(info.Length() == 1);
        JSContext *ctx = info.GetContext();
        std::string nodeId = JQString(ctx, info[0]).getString();

        std::vector<std::string> childIds = ai->getChildren(nodeId);
        Bson::array result;
        for (const auto &id : childIds)
            result.push_back(id);
        info.GetReturnValue().Set(result);
    }
    catch (const std::exception &e)
    {
        info.GetReturnValue().ThrowInternalError(e.what());
    }
}
void JSAI::switchToNode(JQFunctionInfo &info)
{
    try
    {
        auto ai = getAIObject();
        ASSERT(ai != nullptr);
        ASSERT(info.Length() == 1);
        JSContext *ctx = info.GetContext();
        std::string nodeId = JQString(ctx, info[0]).getString();

        info.GetReturnValue().Set(ai->switchNode(nodeId));
    }
    catch (const std::exception &e)
    {
        info.GetReturnValue().ThrowInternalError(e.what());
    }
}
void JSAI::getCurrentNodeId(JQFunctionInfo &info)
{
    try
    {
        ASSERT(getAIObject() != nullptr);
        ASSERT(info.Length() == 0);
        info.GetReturnValue().Set(getAIObject()->getCurrentNodeId());
    }
    catch (const std::exception &e)
    {
        info.GetReturnValue().ThrowInternalError(e.what());
    }
}
void JSAI::getRootNodeId(JQFunctionInfo &info)
{
    try
    {
        ASSERT(getAIObject() != nullptr);
        ASSERT(info.Length() == 0);
        info.GetReturnValue().Set(getAIObject()->getRootNodeId());
    }
    catch (const std::exception &e)
    {
        info.GetReturnValue().ThrowInternalError(e.what());
    }
}

void JSAI::getCurrentConversationId(JQFunctionInfo &info)
{
    try
    {
        info.GetReturnValue().Set(getAIObject()->getConversationId());
    }
    catch (const std::exception &e)
    {
        info.GetReturnValue().ThrowInternalError(e.what());
    }
}

void JSAI::addUserMessage(JQAsyncInfo &info)
{
    try
    {
        ASSERT(getAIObject() != nullptr);
        ASSERT(info.Length() == 1);
        ASSERT(info[0].is_string());
        std::string userMessage = info[0].string_value();
        getAIObject()->addNode(ConversationNode::ROLE_USER, userMessage);
        info.post(true);
    }
    catch (const std::exception &e)
    {
        info.postError(e.what());
    }
}
void JSAI::generateResponse(JQAsyncInfo &info)
{
    try
    {
        ASSERT(getAIObject() != nullptr);
        ASSERT(info.Length() == 0);
        AIStreamCallback callback = [this](const std::string &messageDelta)
        {
            publish("ai_stream", messageDelta);
        };
        info.post(getAIObject()->generateResponse(callback));
    }
    catch (const std::exception &e)
    {
        info.postError(e.what());
    }
}
void JSAI::stopGeneration(JQFunctionInfo &info)
{
    try
    {
        auto ai = getAIObject();
        ASSERT(ai != nullptr);
        ASSERT(info.Length() == 0);
        ai->stopGeneration();
        info.GetReturnValue().Set(true);
    }
    catch (const std::exception &e)
    {
        info.GetReturnValue().ThrowInternalError(e.what());
    }
}
void JSAI::getModels(JQAsyncInfo &info)
{
    try
    {
        ASSERT(getAIObject() != nullptr);
        ASSERT(info.Length() == 0);
        Bson::array modelsArray;
        for (const auto &model : getAIObject()->getModels())
            modelsArray.push_back(model);
        info.post(modelsArray);
    }
    catch (const std::exception &e)
    {
        info.postError(e.what());
    }
}
void JSAI::getUserBalance(JQAsyncInfo &info)
{
    try
    {
        ASSERT(getAIObject() != nullptr);
        ASSERT(info.Length() == 0);
        info.post(getAIObject()->getUserBalance());
    }
    catch (const std::exception &e)
    {
        info.postError(e.what());
    }
}

void JSAI::getConversationList(JQAsyncInfo &info)
{
    try
    {
        ASSERT(getAIObject() != nullptr);
        ASSERT(info.Length() == 0);
        Bson::array conversationsArray;
        auto response = getAIObject()->getConversationList();
        for (const auto &conv : response)
        {
            conversationsArray.push_back(Bson::object{
                {"id", conv.id},
                {"title", conv.title},
                {"createdAt", std::to_string(conv.createdAt)},
                {"updatedAt", std::to_string(conv.updatedAt)}});
        }
        info.post(conversationsArray);
    }
    catch (const std::exception &e)
    {
        info.postError(e.what());
    }
}

void JSAI::createConversation(JQAsyncInfo &info)
{
    try
    {
        ASSERT(getAIObject() != nullptr);
        ASSERT(info.Length() <= 1);
        std::string title = "新对话";
        if (info.Length() == 1 && !info[0].string_value().empty())
            title = info[0].string_value();
        ASSERT(!title.empty());
        getAIObject()->createConversation(title);
        info.post(true);
    }
    catch (const std::exception &e)
    {
        info.postError(e.what());
    }
}

void JSAI::loadConversation(JQAsyncInfo &info)
{
    try
    {
        ASSERT(getAIObject() != nullptr);
        ASSERT(info.Length() == 1);
        ASSERT(info[0].is_string());
        std::string conversationId = info[0].string_value();
        getAIObject()->loadConversation(conversationId);
        info.post(true);
    }
    catch (const std::exception &e)
    {
        info.postError(e.what());
    }
}

void JSAI::deleteConversation(JQAsyncInfo &info)
{
    try
    {
        ASSERT(getAIObject() != nullptr);
        ASSERT(info.Length() == 1);
        ASSERT(info[0].is_string());
        std::string conversationId = info[0].string_value();
        getAIObject()->deleteConversation(conversationId);
        info.post(true);
    }
    catch (const std::exception &e)
    {
        info.postError(e.what());
    }
}

void JSAI::updateConversationTitle(JQAsyncInfo &info)
{
    try
    {
        ASSERT(getAIObject() != nullptr);
        ASSERT(info.Length() == 2);
        ASSERT(info[0].is_string());
        ASSERT(info[1].is_string());
        std::string conversationId = info[0].string_value();
        std::string title = info[1].string_value();
        getAIObject()->updateConversationTitle(conversationId, title);
        info.post(true);
    }
    catch (const std::exception &e)
    {
        info.postError(e.what());
    }
}

void JSAI::previewConfig(JQFunctionInfo &info)
{
    try {
        pendingImport = {};
        ASSERT(info.Length() == 1);
        const auto source = JQString(info.GetContext(), info[0]).getString();
        if (source == "cancel") { info.GetReturnValue().Set(true); return; }
        if (source != "computer" && source != "file") throw std::runtime_error("Invalid import");
        info.GetReturnValue().Set(pendingImport.preview(source == "computer"));
    } catch (...) {
        pendingImport = {};
        // A JSON parse exception can contain parts of the input.
        info.GetReturnValue().ThrowInternalError("Cannot import AI config");
    }
}

void JSAI::setSettings(JQFunctionInfo &info)
{
    try
    {
        ASSERT(getAIObject() != nullptr);
        ASSERT(info.Length() == 9);
        JSContext *ctx = info.GetContext();
        std::string apiKey = JQString(ctx, info[0]).getString();
        std::string baseUrl = JQString(ctx, info[1]).getString();
        std::string modelName = JQString(ctx, info[2]).getString();
        int maxTokens = JQNumber(ctx, info[3]).getInt32();
        double temperature = JQNumber(ctx, info[4]).getDouble();
        double topP = JQNumber(ctx, info[5]).getDouble();
        std::string systemPrompt = JQString(ctx, info[6]).getString();

        const auto mode = JQString(ctx, info[7]).getString();
        const auto profile = JQString(ctx, info[8]).getString();
        if (mode == "import") apiKey = pendingImport.keyFor(baseUrl, profile);
        else if (mode == "clear") apiKey.clear();
        else if (mode != "keep" && mode != "replace" && mode != "template") throw std::runtime_error("Invalid key mode");
        getAIObject()->setSettings(apiKey, baseUrl, modelName, maxTokens, temperature, topP, systemPrompt, mode == "keep" || mode == "template", profile);
        bool cleaned = (mode != "import" && mode != "template") || pendingImport.finish();
        pendingImport = {};
        info.GetReturnValue().Set(cleaned);
    }
    catch (const std::exception &e)
    {
        info.GetReturnValue().ThrowInternalError(e.what());
    }
}
void JSAI::sessionInfo(JQFunctionInfo &info) {
    try {
        ASSERT(getAIObject() != nullptr);
        info.GetReturnValue().Set(getAIObject()->sessionInfo());
    } catch (...) { info.GetReturnValue().ThrowInternalError("Session unavailable"); }
}
void JSAI::getSettings(JQFunctionInfo &info)
{
    try
    {
        ASSERT(getAIObject() != nullptr);
        ASSERT(info.Length() <= 1);
        SettingsResponse settings = getAIObject()->getSettings(info.Length() ? JQString(info.GetContext(), info[0]).getString() : "");
        info.GetReturnValue().Set(Bson::object{
            {"profile", settings.profile},
            {"hasApiKey", settings.hasApiKey},
            {"keyUnavailable", settings.keyUnavailable},
            {"baseUrl", settings.baseUrl},
            {"modelName", settings.modelName},
            {"maxTokens", settings.maxTokens},
            {"temperature", settings.temperature},
            {"topP", settings.topP},
            {"systemPrompt", settings.systemPrompt}});
    }
    catch (const std::exception &e)
    {
        info.GetReturnValue().ThrowInternalError(e.what());
    }
}

extern JSValue createAI(JQModuleEnv *env)
{
    JQFunctionTemplateRef tpl = JQFunctionTemplate::New(env, "AI");
    tpl->InstanceTemplate()->setObjectCreator([]()
                                              { return new JSAI(); });

    tpl->SetProtoMethod("initialize", &JSAI::initialize);
    tpl->SetProtoMethod("getCurrentPath", &JSAI::getCurrentPath);
    tpl->SetProtoMethod("getChildNodes", &JSAI::getChildNodes);
    tpl->SetProtoMethod("switchToNode", &JSAI::switchToNode);
    tpl->SetProtoMethod("getCurrentNodeId", &JSAI::getCurrentNodeId);
    tpl->SetProtoMethod("getRootNodeId", &JSAI::getRootNodeId);
    tpl->SetProtoMethod("getCurrentConversationId", &JSAI::getCurrentConversationId);

    tpl->SetProtoMethodPromise("addUserMessage", &JSAI::addUserMessage);
    tpl->SetProtoMethodPromise("generateResponse", &JSAI::generateResponse);
    tpl->SetProtoMethod("stopGeneration", &JSAI::stopGeneration);
    tpl->SetProtoMethodPromise("getModels", &JSAI::getModels);
    tpl->SetProtoMethodPromise("getUserBalance", &JSAI::getUserBalance);

    tpl->SetProtoMethodPromise("getConversationList", &JSAI::getConversationList);
    tpl->SetProtoMethodPromise("createConversation", &JSAI::createConversation);
    tpl->SetProtoMethodPromise("loadConversation", &JSAI::loadConversation);
    tpl->SetProtoMethodPromise("deleteConversation", &JSAI::deleteConversation);
    tpl->SetProtoMethodPromise("updateConversationTitle", &JSAI::updateConversationTitle);

    tpl->SetProtoMethod("previewConfig", &JSAI::previewConfig);
    tpl->SetProtoMethod("setSettings", &JSAI::setSettings);
    tpl->SetProtoMethod("sessionInfo", &JSAI::sessionInfo);
    tpl->SetProtoMethod("getSettings", &JSAI::getSettings);

    JSAI::InitTpl(tpl);
    return tpl->CallConstructor();
}
