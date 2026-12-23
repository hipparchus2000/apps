#!/usr/bin/env bash
# Manual debug APK build (no Gradle): aapt2 + javac + d8 + apksigner.
# Why: sandbox blocks Java TCP, so Gradle cannot fetch dependencies here.
# This packages the same www/ content in a minimal native WebView shell for
# tablet testing. Store builds remain Capacitor + CI (see README).
set -euo pipefail
SDK="${ANDROID_HOME:-$HOME/workspace/.toolchains/android-sdk}"
BT="$SDK/build-tools/37.0.0"
AJAR="$SDK/platforms/android-37/android.jar"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
OUT="$ROOT/dist"; mkdir -p "$OUT"
KS="$ROOT/dist/debug.keystore"
if [ ! -f "$KS" ]; then
  keytool -genkeypair -keystore "$KS" -storepass android -keypass android \
    -alias androiddebugkey -keyalg RSA -keysize 2048 -validity 10000 \
    -dname "CN=LenaOS Team Debug,O=LenaOS Team,C=GB" >/dev/null 2>&1
fi
build() { # app pkg label
  local app="$1" pkg="$2" label="$3"
  local work="$ROOT/dist/build-$app"; rm -rf "$work"; mkdir -p "$work"/{res,assets,classes,dex,src}
  # resources: launcher icons + strings only (no appcompat styles)
  cp -r "$ROOT/$app/android/app/src/main/res/mipmap-"* "$work/res/" 2>/dev/null || true
  mkdir -p "$work/res/drawable" "$work/res/drawable-v24" "$work/res/values"
  cp "$ROOT/$app/android/app/src/main/res/drawable/ic_launcher_background.xml" "$work/res/drawable/" 2>/dev/null || true
  cp "$ROOT/$app/android/app/src/main/res/drawable-v24/ic_launcher_foreground.xml" "$work/res/drawable-v24/" 2>/dev/null || true
  cp "$ROOT/$app/android/app/src/main/res/values/strings.xml" "$work/res/values/"
  cp "$ROOT/$app/android/app/src/main/res/values/ic_launcher_background.xml" "$work/res/values/" 2>/dev/null || true
  cp -r "$ROOT/$app/www/." "$work/assets/"
  cat > "$work/AndroidManifest.xml" <<EOF
<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android"
    package="$pkg" android:versionCode="${VERSION_CODE:-2}" android:versionName="${VERSION_NAME:-0.1.1-test}">
    <uses-sdk android:minSdkVersion="26" android:targetSdkVersion="37"/>
    <application android:label="$label" android:icon="@mipmap/ic_launcher"
        android:roundIcon="@mipmap/ic_launcher_round" android:allowBackup="true"
        android:theme="@android:style/Theme.Material.Light.NoActionBar">
        <activity android:name=".MainActivity" android:exported="true"
            android:configChanges="orientation|keyboardHidden|keyboard|screenSize|locale|smallestScreenSize|screenLayout|uiMode|density">
            <intent-filter>
                <action android:name="android.intent.action.MAIN"/>
                <category android:name="android.intent.category.LAUNCHER"/>
            </intent-filter>
        </activity>
    </application>
</manifest>
EOF
  local pkgdir="${pkg//.//}"; mkdir -p "$work/src/$pkgdir"
  cat > "$work/src/$pkgdir/MainActivity.java" <<EOF
package $pkg;
import android.app.Activity; import android.content.ClipData; import android.content.ClipboardManager;
import android.content.ContentValues; import android.content.Context; import android.content.Intent;
import android.net.Uri; import android.os.Build; import android.os.Bundle; import android.os.Environment;
import android.provider.MediaStore; import android.util.Base64; import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback; import android.webkit.WebChromeClient;
import android.webkit.WebSettings; import android.webkit.WebView; import android.webkit.WebViewClient;
import android.widget.Toast; import java.io.File; import java.io.FileOutputStream; import java.io.OutputStream;
public class MainActivity extends Activity {
    private WebView web;
    private ValueCallback<Uri[]> fileCallback;
    public class Bridge {
        @JavascriptInterface public void saveFile(String name, String mime, String b64) {
            try {
                byte[] data = Base64.decode(b64, Base64.DEFAULT);
                String safe = name.replaceAll("[^A-Za-z0-9._-]", "_");
                if (Build.VERSION.SDK_INT >= 29) {
                    ContentValues v = new ContentValues();
                    v.put(MediaStore.Downloads.DISPLAY_NAME, safe);
                    v.put(MediaStore.Downloads.MIME_TYPE, mime);
                    Uri uri = getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, v);
                    OutputStream o = getContentResolver().openOutputStream(uri);
                    o.write(data); o.close();
                } else {
                    File dir = getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS);
                    OutputStream o = new FileOutputStream(new File(dir, safe));
                    o.write(data); o.close();
                }
                runOnUiThread(() -> Toast.makeText(MainActivity.this,
                    "Saved to Downloads: " + safe, Toast.LENGTH_LONG).show());
            } catch (Exception e) {
                runOnUiThread(() -> Toast.makeText(MainActivity.this,
                    "Save failed: " + e.getMessage(), Toast.LENGTH_LONG).show());
            }
        }
        @JavascriptInterface public void copyText(String text) {
            ClipboardManager cm = (ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE);
            cm.setPrimaryClip(ClipData.newPlainText("LenaOffice", text));
        }
        @JavascriptInterface public String getClipboardText() {
            ClipboardManager cm = (ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE);
            if (cm.hasPrimaryClip() && cm.getPrimaryClip().getItemCount() > 0) {
                CharSequence t = cm.getPrimaryClip().getItemAt(0).coerceToText(MainActivity.this);
                return t == null ? "" : t.toString();
            }
            return "";
        }
    }
    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        web = new WebView(this);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true); s.setDomStorageEnabled(true);
        s.setAllowFileAccess(true); s.setAllowContentAccess(true);
        s.setAllowFileAccessFromFileURLs(true); s.setAllowUniversalAccessFromFileURLs(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        web.setWebViewClient(new WebViewClient());
        web.addJavascriptInterface(new Bridge(), "LenaAndroid");
        web.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView w,
                    ValueCallback<Uri[]> cb, FileChooserParams params) {
                if (fileCallback != null) fileCallback.onReceiveValue(null);
                fileCallback = cb;
                Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                i.addCategory(Intent.CATEGORY_OPENABLE);
                i.setType("*/*");
                try { startActivityForResult(i, 42); }
                catch (Exception e) { fileCallback = null; cb.onReceiveValue(null); }
                return true;
            }
        });
        setContentView(web);
        if (b == null) web.loadUrl("file:///android_asset/index.html");
        else web.restoreState(b);
    }
    @Override protected void onActivityResult(int req, int res, Intent data) {
        super.onActivityResult(req, res, data);
        if (req == 42 && fileCallback != null) {
            Uri[] out = null;
            if (res == RESULT_OK && data != null && data.getData() != null)
                out = new Uri[]{ data.getData() };
            fileCallback.onReceiveValue(out);
            fileCallback = null;
        }
    }
    @Override protected void onSaveInstanceState(Bundle b) { super.onSaveInstanceState(b); web.saveState(b); }
    @Override public void onBackPressed() { if (web.canGoBack()) web.goBack(); else super.onBackPressed(); }
}
EOF
  "$BT/aapt2" compile --dir "$work/res" -o "$work/compiled.zip"
  "$BT/aapt2" link -o "$work/unsigned.apk" -I "$AJAR" --manifest "$work/AndroidManifest.xml" \
      -A "$work/assets" "$work/compiled.zip"
  javac -cp "$AJAR" -d "$work/classes" "$work/src/$pkgdir/MainActivity.java"
  "$BT/d8" --lib "$AJAR" --output "$work/dex" $(find "$work/classes" -name '*.class')
  (cd "$work/dex" && zip -q "$work/unsigned.apk" classes.dex)
  "$BT/zipalign" -f 4 "$work/unsigned.apk" "$work/aligned.apk"
  "$BT/apksigner" sign --ks "$KS" --ks-pass pass:android --key-pass pass:android \
      --out "$OUT/$app-test.apk" "$work/aligned.apk"
  "$BT/apksigner" verify "$OUT/$app-test.apk"
  "$BT/aapt" dump badging "$OUT/$app-test.apk" | head -3
  ls -lh "$OUT/$app-test.apk"; sha256sum "$OUT/$app-test.apk"
}
# Optional arg: build one app only, e.g. manual-apk.sh lena-games
case "${1:-all}" in
  lena-games)  build lena-games uk.co.lenaosteam.games "Lena Games" ;;
  lena-office) build lena-office uk.co.lenaosteam.office "Lena Office" ;;
  all) build lena-games uk.co.lenaosteam.games "Lena Games"
       build lena-office uk.co.lenaosteam.office "Lena Office" ;;
  *) echo "usage: manual-apk.sh [lena-games|lena-office]" >&2; exit 2 ;;
esac
