// Says when fingers start and stop scrolling on a trackpad. macOS knows; Electron doesn't pass
// it on. Watches only events already on their way to this app, and reads nothing else of them.
#import <AppKit/AppKit.h>
#include <node_api.h>

static napi_env env;
static napi_ref listener;

static void tell(bool down) {
  napi_handle_scope scope;
  if (napi_open_handle_scope(env, &scope) != napi_ok) return;
  napi_value fn, global, arg;
  napi_get_reference_value(env, listener, &fn);
  napi_get_global(env, &global);
  napi_get_boolean(env, down, &arg);
  napi_make_callback(env, NULL, global, fn, 1, &arg, NULL);
  napi_close_handle_scope(env, scope);
}

static napi_value watch(napi_env e, napi_callback_info info) {
  if (listener) return NULL;
  size_t count = 1;
  napi_value fn;
  napi_get_cb_info(e, info, &count, &fn, NULL, NULL);
  env = e;
  napi_create_reference(e, fn, 1, &listener);
  [NSEvent addLocalMonitorForEventsMatchingMask:NSEventMaskScrollWheel
                                        handler:^NSEvent *(NSEvent *event) {
    if (event.phase & NSEventPhaseBegan) tell(true);
    if (event.phase & (NSEventPhaseEnded | NSEventPhaseCancelled)) tell(false);
    return event;
  }];
  return NULL;
}

NAPI_MODULE_INIT() {
  napi_value fn;
  napi_create_function(env, "watch", NAPI_AUTO_LENGTH, watch, NULL, &fn);
  napi_set_named_property(env, exports, "watch", fn);
  return exports;
}
