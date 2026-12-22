// Local mode's server, `crates/ios` (docs/ios.md#本机模式). Those returning a string answer with JSON,
// handed back to `getdone_free`.

#include <stdbool.h>
#include <stdint.h>

char *getdone_start(const char *dir, uint16_t port);
void getdone_stop(void);
char *getdone_session(void);
void getdone_pull(uint64_t wait_ms);
bool getdone_answers(void);
char *getdone_backup(const char *to);
char *getdone_prepare(const char *dir, const char *from);
char *getdone_commit(const char *dir);
char *getdone_file_name(const char *name);
void getdone_speak(const char *language);
void getdone_free(char *s);
