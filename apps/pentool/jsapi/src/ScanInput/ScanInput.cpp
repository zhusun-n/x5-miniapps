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

#include "ScanInput.hpp"
#include <unistd.h>

ScanInput::ScanInput() : database("/userdisk/database/history.db") {}

void ScanInput::initialize(ScanInputCallback callback)
{
    std::lock_guard<std::mutex> lock(guard);
    if (initialized)
        return;

    initialized = true;
    this->scanListenThread = std::make_unique<std::thread>(
        [this, callback]()
        {
            std::string lastString;
            bool first = true;
            while (this->initialized)
            {
                try {
                    auto historyData = database.select("table_history")
                                           .select("word")
                                           .order("timestamp", false)
                                           .limit(1)
                                           .execute();
                    if (historyData.size())
                    {
                        std::string currentString = historyData[0]["word"];
                        if (!currentString.empty() && currentString != lastString)
                        {
                            if (!first && initialized)
                            {
                                system("miniapp_cli start 8001749644971193 softKeyboard");
                                if (initialized) callback(currentString);
                            }
                            lastString = currentString;
                        }
                    }
                    first = false;
                } catch (const std::exception &) { /* history may be temporarily unavailable */ }
                for (int i=0;i<5 && initialized;++i) usleep(100000);
            }
        });

}
void ScanInput::deinitialize()
{
    std::lock_guard<std::mutex> lock(guard);
    if (!initialized)
        return;

    initialized = false;
    if (scanListenThread && scanListenThread->joinable()) scanListenThread->join();
}
