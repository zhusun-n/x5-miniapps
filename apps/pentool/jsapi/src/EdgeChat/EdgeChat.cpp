#include "EdgeChat.hpp"
#include "AI/KeyStore.hpp"
#include "Fetch.hpp"
#include <fcntl.h>
#include <sys/stat.h>
#include <unistd.h>
#include <mutex>
#include <stdexcept>

namespace {
using json = nlohmann::json;
constexpr char origin[] = "https://chat.10171017.xyz";
constexpr char storage[] = "/userdata/.pentool-edgechat";
constexpr char computer[] = "/tmp/pentool-edgechat.json";
constexpr char favorite[] = "/userdisk/Favorite/pentool-edgechat.json";
const std::string binding = std::string("edgechat|") + origin;
std::mutex lock;

std::string readSmall(const char* path) {
    int fd = open(path, O_RDONLY | O_NOFOLLOW | O_NONBLOCK | O_CLOEXEC);
    if (fd < 0) return {};
    struct stat st{};
    char data[4096];
    bool ok = !fstat(fd,&st) && S_ISREG(st.st_mode) && st.st_size > 0 &&
        st.st_size <= sizeof(data) && read(fd,data,st.st_size) == st.st_size;
    close(fd);
    return ok ? std::string(data,st.st_size) : "";
}

void save(const std::string& key) {
    const auto sealed = KeyStore::seal(key,binding);
    char tmp[] = "/userdata/.pentool-edgechat.XXXXXX";
    int fd = mkstemp(tmp);
    if (fd < 0) throw std::runtime_error("storage");
    bool ok = write(fd,sealed.data(),sealed.size()) == (ssize_t)sealed.size() && fsync(fd)==0;
    close(fd);
    if (!ok || rename(tmp,storage)) {
        unlink(tmp);
        throw std::runtime_error("storage");
    }
}

json request(const std::string& op, const json& args) {
    std::lock_guard<std::mutex> guard(lock);
    if (op=="clear") {
        if (unlink(storage) && errno!=ENOENT) return {{"error","storage"}};
        return {{"ok",true}};
    }
    const char* path = op=="computer" ? computer : op=="file" ? favorite : nullptr;
    std::string key, raw;
    if (path) {
        raw = readSmall(path);
        // USB staging is single-use, including invalid or revoked credentials.
        if (path==computer && unlink(path) && errno!=ENOENT) return {{"error","storage"}};
        if (raw.empty()) return {{"error","missing"}};
        const auto cfg=json::parse(raw,nullptr,false);
        if (!cfg.is_object() || cfg.value("baseUrl","")!=origin) return {{"error","origin"}};
        key=cfg.value("apiKey","");
    } else {
        auto data=readSmall(storage);
        if (data.empty()) return {{"error","setup"}};
        key=KeyStore::openKey(data,binding);
    }
    if (key.size()!=67 || key.compare(0,3,"ec_") || key.find_first_not_of("0123456789abcdef",3)!=std::string::npos)
        return {{"error","format"}};
    std::string route;
    json payload;
    if (path || op=="inbox") route="/inbox";
    else if (op=="contacts") route="/contacts";
    else {
        auto id=args.at("id").get<int64_t>();
        if (id<=0) return {{"error","invalid"}};
        if (op=="open") {
            route="/open";
            payload={{"userId",id}};
        } else {
            route="/dm/"+std::to_string(id);
            if (op=="read") {
                route+="/read";
                payload={{"messageId",args.at("messageId")}};
            } else if (op=="send") {
                route+="/messages";
                payload={{"content",args.at("content")},{"clientMessageId",args.at("clientMessageId")}};
            } else if (op=="messages") {
                route+="/messages";
                auto before=args.value("before",int64_t(0));
                if (before>0) route+="?before="+std::to_string(before);
            } else return {{"error","invalid"}};
        }
    }
    FetchOptions options;
    options.followRedirects=false;
    options.timeout=16;
    options.headers={{"Authorization","Bearer "+key},{"Accept","application/json"},{"User-Agent","PenTool-X5/1.2.28"}};
    if (!payload.is_null()) {
        options.method="POST";
        options.body=payload.dump();
        options.headers["Content-Type"]="application/json";
    }
    auto result=Fetch::fetch(std::string(origin)+"/api/device/v1"+route,options);
    if (!result.isOk()) return {{"error",std::to_string(result.status)}};
    auto data=json::parse(result.body,nullptr,false);
    if (!data.is_object()) return {{"error","network"}};
    if (path) {
        if (!data.contains("user") || !data.at("user").contains("userId") || !data.at("items").is_array())
            return {{"error","invalid"}};
        try { save(key); } catch (...) { return {{"error","storage"}}; }
        data["cleaned"]=path==computer || (readSmall(path)==raw && unlink(path)==0);
    }
    return data;
}

class EdgeChat : public JQUTIL_NS::JQPublishObject {
public:
    void call(JQUTIL_NS::JQAsyncInfo& info) {
        try {
            if (info.Length()!=2) throw std::runtime_error("arguments");
            std::string op=info[0].string_value(), args=info[1].string_value();
            info.post(request(op,json::parse(args)).dump());
        } catch (...) {
            info.post(std::string("{\"error\":\"network\"}"));
        }
    }
};
}

JSValue createEdgeChat(JQUTIL_NS::JQModuleEnv* env) {
    using namespace JQUTIL_NS;
    JQFunctionTemplateRef tpl = JQFunctionTemplate::New(env,"EdgeChat");
    tpl->InstanceTemplate()->setObjectCreator([](){return new EdgeChat();});
    tpl->SetProtoMethodPromise("call",&EdgeChat::call);
    EdgeChat::InitTpl(tpl);
    return tpl->CallConstructor();
}
