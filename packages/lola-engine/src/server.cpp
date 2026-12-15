// Desktop host for the LolaSpeak conversation engine, run by the API as a child process.
//
//   lola_engine <configJson>      (or the EngineConfig JSON as the first stdin line)
//
// After loading, it prints one "ready <EngineInfo>" line, then answers one JSON line on stdout
// for every command line on stdin:
//   info               -> EngineInfo
//   start <json>       -> EngineResponse for a StartRequest
//   respond <json>     -> EngineResponse for a RespondRequest
//   quit               -> exits
// The messages are the ones in engine-api EngineProtocol.kt (the same as libengine.so on Android).

#include <clocale>
#include <cstdio>
#include <iostream>
#include <string>

#include "host.h"

int main(int argc, char** argv) {
#ifdef _WIN32
    // Make fopen/rename/remove treat paths as UTF-8 (UCRT), so user folders with any characters work.
    std::setlocale(LC_CTYPE, ".UTF8");
#endif
    std::ios::sync_with_stdio(false);

    std::string config;
    if (argc >= 2) {
        config = argv[1];
    } else if (!std::getline(std::cin, config)) {
        std::cerr << "usage: lola_engine [configJson]\n";
        return 2;
    }
    if (!config.empty() && config.back() == '\r') config.pop_back();

    std::unique_ptr<lola::EngineHost> host;
    try {
        host = lola::EngineHost::create(config);
    } catch (const std::exception& e) {
        std::cerr << "engine load failed: " << e.what() << "\n";
        return 1;
    }
    std::cout << "ready " << host->infoJson() << '\n' << std::flush;

    std::string line;
    while (std::getline(std::cin, line)) {
        if (!line.empty() && line.back() == '\r') line.pop_back();
        if (line.empty()) continue;
        std::string out;
        if (line == "info") out = host->infoJson();
        else if (line.rfind("start ", 0) == 0) out = host->start(line.substr(6));
        else if (line.rfind("respond ", 0) == 0) out = host->respond(line.substr(8));
        else if (line == "quit") break;
        else out = lola::EngineHost::errorJson("unknown command");
        std::cout << out << '\n' << std::flush;
    }
    return 0;
}
