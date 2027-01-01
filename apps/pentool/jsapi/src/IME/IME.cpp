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

#include "IME.hpp"
#include "strUtils.hpp"
#include <algorithm>
#include <cmath>
#include <sstream>
#include <string.h>
#include <stdlib.h>
#include "rawdict_data.hpp"

IME::IME() : database("/userdisk/database/langningchen-ime.db")
{
    database.table("ime_dict")
        .column("pinyin", TABLE::TEXT, TABLE::NOT_NULL)
        .column("hanZi", TABLE::TEXT, TABLE::NOT_NULL | TABLE::UNIQUE)
        .column("freq", TABLE::REAL, TABLE::NOT_NULL)
        .execute();

    pinyinDict.reserve(100000);
    pinyinUnits.reserve(500);
}

void IME::indexSpelling(const std::string &key)
{
    std::string joined = key;
    joined.erase(std::remove(joined.begin(), joined.end(), ' '), joined.end());
    if (joined.empty()) return;
    spellings.emplace(joined, &key);
    std::string abbreviation;
    for (size_t i=0; i<key.size(); ++i)
        if (i==0 || key[i-1]==' ') abbreviation += key[i];
    if (abbreviation.size()>=2) initials.emplace(abbreviation,&key);
    longest = std::max(longest, joined.size());
}

void IME::insert(const Pinyin &pinyin, const std::string &hanZi, double freq)
{
    std::string pinyinStr = strUtils::join(pinyin, " ");
    auto result = pinyinDict.try_emplace(pinyinStr);
    if (initialized && result.second) indexSpelling(result.first->first);
    auto &entries = result.first->second;
    auto it = std::find_if(entries.begin(), entries.end(),
                           [&hanZi](const DictEntry &entry)
                           { return entry.hanZi == hanZi; });
    if (it != entries.end())
        it->freq = freq;
    else
        entries.push_back({hanZi, freq});
    std::sort(entries.begin(), entries.end(),
              [](const DictEntry &a, const DictEntry &b)
              { return a.freq > b.freq; });
}
double IME::getFreq(const Pinyin &pinyin, const std::string &hanZi)
{
    std::string pinyinStr = strUtils::join(pinyin, " ");
    auto it = pinyinDict.find(pinyinStr);
    if (it == pinyinDict.end())
        return 0;

    for (const auto &entry : it->second)
    {
        if (entry.hanZi == hanZi)
            return entry.freq;
    }
    return 0;
}

void IME::initialize()
{
    if (initialized)
        return;

    pinyinDict.reserve(65000);

    enum ParseState
    {
        HAN_ZI,
        FREQ,
        FLAG,
        PIN_YIN
    };

    const char *data = RAWDICT_DATA.c_str();
    const char *dataEnd = data + RAWDICT_DATA.length();
    const char *pos = data;

    char buffer[128];
    size_t bufferPos = 0;
    ParseState state = HAN_ZI;

    std::string hanZi, pinyinStr;
    double freq = 0;
    int flag = 0;

    while (pos < dataEnd)
    {
        char ch = *pos++;
        if (ch == '\r') continue;
        if (ch != ' ' && ch != '\n')
        {
            if (bufferPos + 1 >= sizeof(buffer)) throw std::runtime_error("Invalid dictionary token");
            buffer[bufferPos++] = ch;
        }
        else
            switch (state)
            {
            case HAN_ZI:
                if (ch == ' ')
                {
                    buffer[bufferPos] = '\0';
                    hanZi.assign(buffer, bufferPos);
                    state = FREQ;
                    bufferPos = 0;
                }
                else if (ch == '\n')
                {
                    bufferPos = 0;
                    state = HAN_ZI;
                    hanZi.clear();
                    pinyinStr.clear();
                }
                break;

            case FREQ:
                buffer[bufferPos] = '\0';
                freq = std::strtod(buffer, nullptr);
                state = FLAG;
                bufferPos = 0;
                break;

            case FLAG:
                buffer[bufferPos] = '\0';
                flag = std::atoi(buffer);
                if (flag == 0)
                {
                    state = PIN_YIN;
                    bufferPos = 0;
                }
                else
                {
                    while (pos < dataEnd && *pos != '\n')
                        ++pos;

                    bufferPos = 0;
                    state = HAN_ZI;
                    hanZi.clear();
                    pinyinStr.clear();
                }
                break;

            case PIN_YIN:
                buffer[bufferPos] = '\0';
                std::string pinyinUnit(buffer, bufferPos);
                pinyinUnits.insert(pinyinUnit);
                pinyinStr += pinyinUnit + " ";
                bufferPos = 0;
                if (ch == '\n')
                {
                    pinyinStr.pop_back();
                    pinyinDict[std::move(pinyinStr)].emplace_back(DictEntry{std::move(hanZi), freq});

                    state = HAN_ZI;
                    hanZi.clear();
                    pinyinStr.clear();
                }
            }
    }

    // Supplement the bundled dictionary with study and device vocabulary.
    insert({"ci","dian","bi"}, "词典笔", 30000);
    insert({"sao","miao","bi"}, "扫描笔", 12000);
    insert({"pin","yin","shu","ru","fa"}, "拼音输入法", 10000);
    insert({"ren","gong","zhi","neng"}, "人工智能", 20000);
    insert({"yu","yin","shu","ru"}, "语音输入", 9000);
    insert({"ying","yu","dan","ci"}, "英语单词", 9000);
    insert({"yue","du","li","jie"}, "阅读理解", 9000);
    insert({"jie","ti","si","lu"}, "解题思路", 9000);
    insert({"gu","shi","ci"}, "古诗词", 9000);
    insert({"shu","xue","ti"}, "数学题", 9000);
    auto rows = database.select("ime_dict").select("pinyin").select("hanZi").select("freq").execute();
    for (const auto &row : rows)
    {
        Pinyin pinyin = strUtils::split(row.at("pinyin"), " ");
        for (const auto &pinyinUnit : pinyin)
            pinyinUnits.insert(pinyinUnit);
        std::string hanZi = row.at("hanZi");
        double freq = std::stod(row.at("freq"));
        insert(pinyin, hanZi, freq);
    }

    spellings.reserve(pinyinDict.size());
    for (const auto &item : pinyinDict) indexSpelling(item.first);
    initialized = true;
}
std::vector<Candidate> IME::getCandidates(const std::string &rawPinyin)
{
    // Find every prefix (including ambiguous syllable boundaries) and
    // the highest-scoring complete sequence of dictionary words.
    const size_t n = rawPinyin.size();
    if (!n || n > 96) return {};
    struct Path { double cost = 1e30; size_t end = 0; const std::string *key = nullptr; std::string word; };
    std::vector<Path> best(n + 1);
    best[n].cost = 0;
    std::vector<Candidate> candidates;
    for (size_t start = n; start-- > 0;) {
        for (size_t end = std::min(n, start + longest); end > start; --end) {
            if (start && end < n && !best[end].key) continue;
            auto range = spellings.equal_range(rawPinyin.substr(start, end - start));
            for (auto it = range.first; it != range.second; ++it) {
                const auto &key = *it->second;
                const auto &entries = pinyinDict.at(key);
                for (const auto &entry : entries) {
                    if (!start) candidates.push_back({strUtils::split(key," "),entry.hanZi,entry.freq});
                    const double cost = best[end].cost + 20.0 - std::log1p(entry.freq);
                    if (cost < best[start].cost) best[start] = {cost,end,&key,entry.hanZi};
                }
            }
        }
    }
    if (!best[0].key && n>=2) {
        auto range = initials.equal_range(rawPinyin);
        for (auto it=range.first; it!=range.second; ++it)
            for (const auto &entry : pinyinDict.at(*it->second))
                candidates.push_back({{rawPinyin},entry.hanZi,entry.freq});
    }
    std::sort(candidates.begin(), candidates.end(), [](const Candidate &a, const Candidate &b) {
        size_t x=0,y=0;
        for (auto &p : a.pinyin) x+=p.size();
        for (auto &p : b.pinyin) y+=p.size();
        return x != y ? x > y : a.freq > b.freq;
    });
    if (best[0].key && best[0].end < n) {
        Candidate phrase{{},"",0};
        for (size_t i=0; i<n; i=best[i].end) {
            auto units = strUtils::split(*best[i].key," ");
            phrase.pinyin.insert(phrase.pinyin.end(),units.begin(),units.end());
            phrase.hanZi += best[i].word;
        }
        if (candidates.empty() || candidates.front().hanZi != phrase.hanZi)
            candidates.insert(candidates.begin(),std::move(phrase));
    }
    return candidates;
}
void IME::updateWordFrequency(const Pinyin &pinyin, const std::string &hanZi)
{
    double freq = getFreq(pinyin, hanZi);
    double newFreq = freq ? freq + 100 : 500;
    insert(pinyin, hanZi, newFreq);

    std::string pinyinStr = strUtils::join(pinyin, " ");
    auto data = database.select("ime_dict").where("pinyin", pinyinStr).where("hanZi", hanZi).execute();
    if (data.empty())
    {
        database.insert("ime_dict")
            .value("pinyin", pinyinStr)
            .value("hanZi", hanZi)
            .value("freq", newFreq)
            .execute();
    }
    else
    {
        database.update("ime_dict")
            .set("freq", std::to_string(newFreq))
            .where("pinyin", pinyinStr)
            .where("hanZi", hanZi)
            .execute();
    }
}
Pinyin IME::splitPinyin(const std::string &rawPinyin)
{
    Pinyin pinyin;
    size_t i = 0;
    while (i < rawPinyin.size())
    {
        bool matched = false;
        for (int len = std::min(MAX_PINYIN_UNIT_LENGTH, rawPinyin.size() - i); len >= 1; --len)
        {
            std::string segment = rawPinyin.substr(i, len);
            if (pinyinUnits.count(segment))
            {
                pinyin.push_back(segment);
                i += len;
                matched = true;
                break;
            }
        }
        if (!matched)
        {
            pinyin.push_back(std::string(1, rawPinyin[i]));
            ++i;
        }
    }
    return pinyin;
}
