//! WKWebView must reject click-through on controls. Ask the webview to hit-test
//! an activation press, then drag with that exact AppKit event if still held.
use std::{cell::RefCell, ptr::NonNull};

use block2::RcBlock;
use objc2::{rc::Retained, runtime::AnyObject, MainThreadMarker, Message};
use objc2_app_kit::{NSEvent, NSEventMask, NSEventType, NSWindow};
use tauri::{Emitter, Manager};

thread_local! {
    static PRESS: RefCell<Option<Retained<NSEvent>>> = const { RefCell::new(None) };
    static MONITOR: RefCell<Option<Retained<AnyObject>>> = const { RefCell::new(None) };
}

fn activation_point(event: &NSEvent, main: *const NSWindow) -> Option<(f64, f64)> {
    if event.r#type() != NSEventType::LeftMouseDown || event.clickCount() != 1 {
        return None;
    }
    let window = event.window(MainThreadMarker::new()?)?;
    if Retained::as_ptr(&window) != main || window.isKeyWindow() {
        return None;
    }
    let view = window.contentView()?;
    // Hit-test the frame first so AppKit retains its own traffic lights.
    // SAFETY: the content view is attached to the retained window on the main thread.
    let frame = unsafe { view.superview() }?;
    let point = event.locationInWindow();
    if !frame.hitTest(point)?.isDescendantOf(&view) {
        return None;
    }
    let local = view.convertPoint_fromView(point, None);
    let y = if view.isFlipped() {
        local.y
    } else {
        view.bounds().size.height - local.y
    };
    Some((local.x, y))
}

pub fn install(app: &tauri::App) -> tauri::Result<()> {
    let Some(main) = app.get_webview_window("main") else {
        return Ok(());
    };
    let target = main.ns_window()?.cast::<NSWindow>();
    let monitor = RcBlock::new(move |raw: NonNull<NSEvent>| {
        // SAFETY: AppKit supplies a live event for the duration of this callback.
        let event = unsafe { raw.as_ref() };
        // Mouse-up or a newer press cancels a delayed response from the webview.
        PRESS.set(None);
        if let Some((x, y)) = activation_point(event, target) {
            PRESS.set(Some(event.retain()));
            let _ = main.emit_to("main", "first-press", (event.eventNumber(), x, y));
        }
        raw.as_ptr()
    });
    // SAFETY: AppKit calls local monitors on the main thread. Leave native
    // dispatch intact, including window activation and normal focused clicks.
    MONITOR.set(unsafe {
        NSEvent::addLocalMonitorForEventsMatchingMask_handler(
            NSEventMask::LeftMouseDown | NSEventMask::LeftMouseUp,
            &monitor,
        )
    });
    Ok(())
}

pub fn uninstall() {
    PRESS.set(None);
    if let Some(monitor) = MONITOR.take() {
        // SAFETY: take removes the token exactly once on the AppKit thread.
        unsafe { NSEvent::removeMonitor(&monitor) };
    }
}

#[tauri::command]
pub fn drag_first_press(app: tauri::AppHandle, number: isize) {
    let _ = app.run_on_main_thread(move || {
        let Some(mtm) = MainThreadMarker::new() else {
            return;
        };
        let event =
            PRESS.with_borrow_mut(|pending| pending.take_if(|press| press.eventNumber() == number));
        let Some(event) = event else { return };
        if NSEvent::pressedMouseButtons() & 1 != 0 {
            if let Some(window) = event.window(mtm) {
                window.performWindowDragWithEvent(&event);
            }
        }
    });
}
