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

#include "Fetch.hpp"
#include <PenToolCA.hpp>
#include <memory>
#include "strUtils.hpp"
#include <iostream>
#include <sstream>

Response::Response(int status, std::string body) : status(status), body(body), ok(status >= 200 && status < 300) {}
nlohmann::json Response::json()
{
    try
    {
        return nlohmann::json::parse(body);
    }
    catch (const nlohmann::json::parse_error &e)
    {
        throw std::runtime_error("Failed to parse JSON: " + std::string(e.what()));
    }
}
std::string Response::text() { return body; }
bool Response::isOk() { return ok; }

size_t Fetch::WriteCallback(void *contents, size_t size, size_t nmemb, std::string *data)
{
    size_t totalSize = size * nmemb;
    data->append((char *)contents, totalSize);
    return totalSize;
}

static int xferinfo(void *clientp, curl_off_t dltotal, curl_off_t dlnow, curl_off_t ultotal, curl_off_t ulnow)
{
    const FetchOptions *options = static_cast<const FetchOptions *>(clientp);
    if (options && options->cancelled && options->cancelled->load())
        return 1;
    return 0;
}
struct StreamState {
    const FetchOptions &options;
    std::string pending;
};

size_t Fetch::StreamWriteCallback(void *contents, size_t size, size_t nmemb, void *userdata)
{
    size_t totalSize = size * nmemb;
    try
    {
        auto &state = *static_cast<StreamState *>(userdata);
        const auto *options = &state.options;
        if (options->cancelled && options->cancelled->load())
            return 0;
        if (options && options->streamCallback)
        {
            state.pending.append(static_cast<char *>(contents), totalSize);
            size_t end;
            while ((end = state.pending.find('\n')) != std::string::npos)
            {
                auto line = strUtils::trimEnd(state.pending.substr(0, end));
                state.pending.erase(0, end + 1);
                if (line.rfind("data:", 0) == 0)
                    options->streamCallback(strUtils::trim(line.substr(5)));
            }
            if (state.pending.size() > 1048576) return 0;
        }
    }
    catch (const std::exception &e)
    {
        return 0;
    }
    return totalSize;
}
size_t Fetch::HeaderCallback(char *buffer, size_t size, size_t nitems, std::unordered_map<std::string, std::string> *headers)
{
    size_t totalSize = size * nitems;
    std::string header(buffer, totalSize);
    header = strUtils::trimEnd(header);
    size_t colonPos = header.find(':');
    if (colonPos != std::string::npos)
    {
        std::string key = header.substr(0, colonPos);
        std::string value = header.substr(colonPos + 1);
        (*headers)[strUtils::trimEnd(key)] = strUtils::trim(value);
    }
    return totalSize;
}

Response Fetch::fetch(const std::string &url, const FetchOptions &options)
{
    auto auth = options.headers.find("Authorization");
    if (auth == options.headers.end()) auth = options.headers.find("x-api-key");
    const bool privateRequest = auth != options.headers.end();
    if (privateRequest && (url.rfind("https://", 0) != 0 || auth->second.size() <= (auth->first == "Authorization" ? 7u : 0u)
        || auth->second.find_first_of("\r\n") != std::string::npos))
        throw std::runtime_error("Configure an HTTPS endpoint and API key");
    std::unique_ptr<CURL, decltype(&curl_easy_cleanup)> handle(curl_easy_init(), curl_easy_cleanup);
    CURL *curl = handle.get();
    if (!curl)
        THROW_CURL_ERROR(CURLE_FAILED_INIT);

    long responseCode = 0;
    std::string responseBody;
    std::unordered_map<std::string, std::string> responseHeaders;

    ASSERT_CURL_OK(curl_easy_setopt(curl, CURLOPT_URL, url.c_str()));
    ASSERT_CURL_OK(curl_easy_setopt(curl, CURLOPT_HEADERFUNCTION, HeaderCallback));
    ASSERT_CURL_OK(curl_easy_setopt(curl, CURLOPT_HEADERDATA, &responseHeaders));
    if (options.timeout > 0)
        ASSERT_CURL_OK(curl_easy_setopt(curl, CURLOPT_TIMEOUT, options.timeout));
    ASSERT_CURL_OK(curl_easy_setopt(curl, CURLOPT_FOLLOWLOCATION, !privateRequest && options.followRedirects ? 1L : 0L));
    ASSERT_CURL_OK(curl_easy_setopt(curl, CURLOPT_SSL_VERIFYPEER, 1L));
    ASSERT_CURL_OK(curl_easy_setopt(curl, CURLOPT_SSL_VERIFYHOST, 2L));
    curl_blob roots{const_cast<char *>(penToolCA), sizeof(penToolCA) - 1, CURL_BLOB_NOCOPY};
    ASSERT_CURL_OK(curl_easy_setopt(curl, CURLOPT_CAINFO_BLOB, &roots));
    ASSERT_CURL_OK(curl_easy_setopt(curl, CURLOPT_CONNECTTIMEOUT, 12L));

    if (options.cancelled)
    {
        ASSERT_CURL_OK(curl_easy_setopt(curl, CURLOPT_XFERINFOFUNCTION, xferinfo));
        ASSERT_CURL_OK(curl_easy_setopt(curl, CURLOPT_XFERINFODATA, &options));
        ASSERT_CURL_OK(curl_easy_setopt(curl, CURLOPT_NOPROGRESS, 0L));
    }

    StreamState streamState{options, {}};
    if (options.stream && options.streamCallback)
    {
        ASSERT_CURL_OK(curl_easy_setopt(curl, CURLOPT_WRITEFUNCTION, StreamWriteCallback));
        ASSERT_CURL_OK(curl_easy_setopt(curl, CURLOPT_WRITEDATA, &streamState));
    }
    else
    {
        ASSERT_CURL_OK(curl_easy_setopt(curl, CURLOPT_WRITEFUNCTION, WriteCallback));
        ASSERT_CURL_OK(curl_easy_setopt(curl, CURLOPT_WRITEDATA, &responseBody));
    }

    if (options.method == "GET")
        ASSERT_CURL_OK(curl_easy_setopt(curl, CURLOPT_HTTPGET, 1L));
    else if (options.method == "POST")
    {
        ASSERT_CURL_OK(curl_easy_setopt(curl, CURLOPT_POST, 1L));
        if (!options.body.empty())
            ASSERT_CURL_OK(curl_easy_setopt(curl, CURLOPT_POSTFIELDS, options.body.c_str()));
    }
    else
    {
        ASSERT_CURL_OK(curl_easy_setopt(curl, CURLOPT_CUSTOMREQUEST, options.method.c_str()));
        if (!options.body.empty())
            ASSERT_CURL_OK(curl_easy_setopt(curl, CURLOPT_POSTFIELDS, options.body.c_str()));
    }

    struct curl_slist *headers = nullptr;
    for (const auto &header : options.headers)
        headers = curl_slist_append(headers, std::string(header.first + ": " + header.second).c_str());
    std::unique_ptr<curl_slist, decltype(&curl_slist_free_all)> headerList(headers, curl_slist_free_all);
    if (headers)
        ASSERT_CURL_OK(curl_easy_setopt(curl, CURLOPT_HTTPHEADER, headers));

    ASSERT_CURL_OK(curl_easy_perform(curl));

    ASSERT_CURL_OK(curl_easy_getinfo(curl, CURLINFO_RESPONSE_CODE, &responseCode));



    Response response(responseCode, responseBody);
    response.headers = responseHeaders;
    return response;
}
