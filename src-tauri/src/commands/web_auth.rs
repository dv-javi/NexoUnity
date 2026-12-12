/// macOS secure sign-in sheet (ASWebAuthenticationSession): a small Safari-based window
/// attached to the app, the only kind of embedded sign-in Google accepts. It closes itself
/// when the provider redirects to `<scheme>://…` and hands that URL back.

/// Returns `Ok(Some(callback_url))`, `Ok(None)` if the user closed the sheet, or an error.
pub async fn authenticate(app: &tauri::AppHandle, url: &str, scheme: &str) -> anyhow::Result<Option<String>> {
    #[cfg(target_os = "macos")]
    {
        mac::authenticate(app, url, scheme).await
    }
    #[cfg(not(target_os = "macos"))]
    {
        let _ = (app, url, scheme);
        anyhow::bail!("El inicio de sesión con proveedor solo está disponible en macOS")
    }
}

/// Closes the sign-in sheet, for flows whose redirect lands on a loopback server instead of
/// the app's URL scheme (the sheet cannot intercept http:// redirects).
pub fn close(app: &tauri::AppHandle) {
    #[cfg(target_os = "macos")]
    let _ = app.run_on_main_thread(|| mac::cancel_active());
    #[cfg(not(target_os = "macos"))]
    let _ = app;
}

#[cfg(target_os = "macos")]
mod mac {
    use block2::RcBlock;
    use objc2::rc::Retained;
    use objc2::runtime::ProtocolObject;
    use objc2::{define_class, msg_send, AnyThread, DefinedClass, MainThreadMarker, MainThreadOnly};
    use objc2_app_kit::NSWindow;
    use objc2_authentication_services::{
        ASPresentationAnchor, ASWebAuthenticationPresentationContextProviding, ASWebAuthenticationSession,
    };
    use objc2_foundation::{NSError, NSObject, NSObjectProtocol, NSString, NSURL};
    use std::cell::RefCell;
    use std::sync::{Arc, Mutex};
    use tauri::Manager;

    type Outcome = Result<Option<String>, String>;
    type Reply = Arc<Mutex<Option<tokio::sync::oneshot::Sender<Outcome>>>>;

    pub struct AnchorIvars {
        window: Retained<NSWindow>,
    }

    define_class!(
        // Tells the sheet which window to attach to.
        #[unsafe(super(NSObject))]
        #[thread_kind = MainThreadOnly]
        #[name = "NexoWebAuthAnchor"]
        #[ivars = AnchorIvars]
        struct Anchor;

        unsafe impl NSObjectProtocol for Anchor {}

        unsafe impl ASWebAuthenticationPresentationContextProviding for Anchor {
            #[unsafe(method_id(presentationAnchorForWebAuthenticationSession:))]
            fn anchor(&self, _session: &ASWebAuthenticationSession) -> Retained<ASPresentationAnchor> {
                // ASPresentationAnchor is typed as NSObject in the bindings; on macOS it is the NSWindow.
                Retained::into_super(Retained::into_super(self.ivars().window.clone()))
            }
        }
    );

    impl Anchor {
        fn new(mtm: MainThreadMarker, window: Retained<NSWindow>) -> Retained<Self> {
            let this = Self::alloc(mtm).set_ivars(AnchorIvars { window });
            unsafe { msg_send![super(this), init] }
        }
    }

    thread_local! {
        // The session and its anchor must outlive `start()`; released when it completes.
        static ACTIVE: RefCell<Option<(Retained<ASWebAuthenticationSession>, Retained<Anchor>)>> = const { RefCell::new(None) };
    }

    pub fn cancel_active() {
        // Take it out first: cancel() calls the completion handler, which also touches ACTIVE.
        let active = ACTIVE.with(|a| a.borrow_mut().take());
        if let Some((session, _anchor)) = &active {
            unsafe { session.cancel() };
        }
    }

    fn reply(tx: &Reply, outcome: Outcome) {
        if let Some(tx) = tx.lock().ok().and_then(|mut g| g.take()) {
            let _ = tx.send(outcome);
        }
    }

    pub async fn authenticate(app: &tauri::AppHandle, url: &str, scheme: &str) -> anyhow::Result<Option<String>> {
        let window = app
            .get_webview_window("main")
            .ok_or_else(|| anyhow::anyhow!("No se encontró la ventana principal"))?;
        // Raw pointers are not Send; the address is only dereferenced on the main thread.
        let ns_window = window.ns_window()? as usize;
        let (tx, rx) = tokio::sync::oneshot::channel::<Outcome>();
        let tx: Reply = Arc::new(Mutex::new(Some(tx)));
        let (url, scheme) = (url.to_string(), scheme.to_string());

        app.run_on_main_thread(move || {
            let Some(mtm) = MainThreadMarker::new() else {
                return reply(&tx, Err("No se está en el hilo principal".into()));
            };
            let Some(window) = (unsafe { Retained::retain(ns_window as *mut NSWindow) }) else {
                return reply(&tx, Err("Ventana no disponible".into()));
            };
            let Some(nsurl) = NSURL::URLWithString(&NSString::from_str(&url)) else {
                return reply(&tx, Err("URL de inicio de sesión no válida".into()));
            };

            let tx_done = tx.clone();
            let handler = RcBlock::new(move |callback: *mut NSURL, error: *mut NSError| {
                let outcome = if let Some(cb) = unsafe { callback.as_ref() } {
                    Ok(cb.absoluteString().map(|s| s.to_string()))
                } else if let Some(err) = unsafe { error.as_ref() } {
                    // ASWebAuthenticationSessionErrorCodeCanceledLogin = 1: the user closed the sheet.
                    if err.code() == 1 { Ok(None) } else { Err(err.localizedDescription().to_string()) }
                } else {
                    Ok(None)
                };
                reply(&tx_done, outcome);
                let finished = ACTIVE.with(|a| a.borrow_mut().take());
                drop(finished);
            });

            #[allow(deprecated)] // the callback-object initializer needs macOS 14.4; the app supports 13.0
            let session = unsafe {
                ASWebAuthenticationSession::initWithURL_callbackURLScheme_completionHandler(
                    ASWebAuthenticationSession::alloc(),
                    &nsurl,
                    Some(&NSString::from_str(&scheme)),
                    RcBlock::as_ptr(&handler),
                )
            };
            let anchor = Anchor::new(mtm, window);
            unsafe {
                session.setPresentationContextProvider(Some(ProtocolObject::from_ref(&*anchor)));
                session.setPrefersEphemeralWebBrowserSession(false);
            }
            if unsafe { session.start() } {
                ACTIVE.with(|a| *a.borrow_mut() = Some((session, anchor)));
            } else {
                reply(&tx, Err("No se pudo abrir la ventana de inicio de sesión".into()));
            }
        })?;

        match rx.await {
            Ok(Ok(v)) => Ok(v),
            Ok(Err(e)) => anyhow::bail!(e),
            Err(_) => anyhow::bail!("La ventana de inicio de sesión se cerró sin respuesta"),
        }
    }
}
