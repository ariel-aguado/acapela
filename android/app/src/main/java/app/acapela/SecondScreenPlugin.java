package app.acapela;

import android.app.Presentation;
import android.content.Context;
import android.hardware.display.DisplayManager;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.Display;
import android.view.WindowManager;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * The TV as a second screen with its own content (app/utils/second-screen.ts).
 *
 * Screen mirroring copies the phone; a "presentation display" does not: when
 * the phone is linked to a TV by Miracast / Smart View, or to an HDMI cable
 * on USB-C, Android offers that screen to apps, and a {@link Presentation}
 * shows a window there while the phone keeps its own. In it goes a WebView
 * with the app's /projector page, served by Capacitor's local server like the
 * main one, so both pages share the origin and BroadcastChannel carries the
 * live state from the console, as between two browser windows.
 */
@CapacitorPlugin(name = "SecondScreen")
public class SecondScreenPlugin extends Plugin {

    private DisplayManager displays;
    private Presentation presentation;
    private WebView projector;
    private final Handler main = new Handler(Looper.getMainLooper());

    private final DisplayManager.DisplayListener listener = new DisplayManager.DisplayListener() {
        @Override
        public void onDisplayAdded(int displayId) {
            changed();
        }

        @Override
        public void onDisplayRemoved(int displayId) {
            if (presentation != null && presentation.getDisplay().getDisplayId() == displayId)
                close();
            changed();
        }

        @Override
        public void onDisplayChanged(int displayId) {
            changed();
        }
    };

    @Override
    public void load() {
        displays = (DisplayManager) getContext().getSystemService(Context.DISPLAY_SERVICE);
        displays.registerDisplayListener(listener, main);
    }

    @Override
    protected void handleOnDestroy() {
        displays.unregisterDisplayListener(listener);
        close();
    }

    private Display target() {
        Display[] found = displays.getDisplays(DisplayManager.DISPLAY_CATEGORY_PRESENTATION);
        return found.length > 0 ? found[0] : null;
    }

    private JSObject status() {
        JSObject out = new JSObject();
        Display display = target();
        out.put("available", display != null);
        out.put("showing", presentation != null && presentation.isShowing());
        if (display != null) {
            android.graphics.Point size = new android.graphics.Point();
            display.getRealSize(size);
            out.put("name", display.getName());
            out.put("width", size.x);
            out.put("height", size.y);
        }
        return out;
    }

    private void changed() {
        notifyListeners("change", status());
    }

    @PluginMethod
    public void getStatus(PluginCall call) {
        call.resolve(status());
    }

    @PluginMethod
    public void show(PluginCall call) {
        String path = call.getString("path", "/projector");
        main.post(() -> {
            Display display = target();
            if (display == null) {
                call.reject("No hay una segunda pantalla conectada.", "NO_DISPLAY");
                return;
            }
            if (presentation != null && presentation.getDisplay().getDisplayId() != display.getDisplayId())
                close();
            if (presentation == null) {
                presentation = new ProjectorPresentation(getActivity(), display, path);
                presentation.setOnDismissListener(d -> {
                    presentation = null;
                    projector = null;
                    keepAwake(false);
                    changed();
                });
                try {
                    presentation.show();
                }
                catch (WindowManager.InvalidDisplayException e) {
                    presentation = null;
                    call.reject("La segunda pantalla ya no está disponible.", "NO_DISPLAY");
                    return;
                }
                keepAwake(true);
            }
            changed();
            call.resolve(status());
        });
    }

    @PluginMethod
    public void hide(PluginCall call) {
        main.post(() -> {
            close();
            call.resolve(status());
        });
    }

    private void close() {
        if (presentation != null)
            presentation.dismiss();
        presentation = null;
        if (projector != null)
            projector.destroy();
        projector = null;
        keepAwake(false);
    }

    /** The phone does not lock while it drives the TV. */
    private void keepAwake(boolean on) {
        if (getActivity() == null)
            return;
        if (on)
            getActivity().getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        else
            getActivity().getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
    }

    private class ProjectorPresentation extends Presentation {
        private final String path;

        ProjectorPresentation(Context outer, Display display, String path) {
            super(outer, display);
            this.path = path;
        }

        @Override
        protected void onCreate(Bundle savedInstanceState) {
            super.onCreate(savedInstanceState);
            WebView view = new WebView(getContext());
            WebSettings settings = view.getSettings();
            settings.setJavaScriptEnabled(true);
            settings.setDomStorageEnabled(true);
            settings.setDatabaseEnabled(true);
            settings.setMediaPlaybackRequiresUserGesture(false);
            view.setBackgroundColor(0xFF000000);
            view.setWebViewClient(new WebViewClient() {
                // The same local server as the main WebView: same origin.
                @Override
                public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest request) {
                    return getBridge().getLocalServer().shouldInterceptRequest(request);
                }
            });
            setContentView(view);
            projector = view;
            view.loadUrl(getBridge().getLocalUrl() + path);
        }
    }
}
