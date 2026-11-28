package ai.squawk.mobile;

import android.content.ContentResolver;
import android.content.ContentValues;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

/**
 * Saves an exported file into the phone's public Downloads folder or a subfolder of it,
 * e.g. Download/Characters/edgar-quill.character.squawk.json (folder "" = Download/ itself).
 * Uses MediaStore (Android 10+), which needs no storage permission.
 */
@CapacitorPlugin(name = "FileSaver")
public class FileSaverPlugin extends Plugin {

    private static final int MAX_BYTES = 50 * 1024 * 1024;

    @PluginMethod
    public void saveToDownloads(PluginCall call) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) {
            call.unavailable("Saving into a Downloads subfolder needs Android 10 or newer.");
            return;
        }
        String folder = call.getString("folder", "");
        String name = call.getString("name", "");
        String text = call.getString("text");
        if (!folder.isEmpty() && !folder.matches("[A-Za-z0-9 _-]{1,40}")) { call.reject("Invalid folder name."); return; }
        String relative = Environment.DIRECTORY_DOWNLOADS + (folder.isEmpty() ? "" : "/" + folder);
        name = name.replaceAll("[\\\\/:*?\"<>|]", "_").trim();
        if (name.isEmpty() || name.startsWith(".") || name.length() > 120) { call.reject("Invalid file name."); return; }
        if (text == null) { call.reject("Nothing to save."); return; }
        byte[] bytes = text.getBytes(StandardCharsets.UTF_8);
        if (bytes.length > MAX_BYTES) { call.reject("The file is too big."); return; }

        ContentResolver resolver = getContext().getContentResolver();
        ContentValues values = new ContentValues();
        values.put(MediaStore.MediaColumns.DISPLAY_NAME, name);
        values.put(MediaStore.MediaColumns.MIME_TYPE, "application/json");
        values.put(MediaStore.MediaColumns.RELATIVE_PATH, relative);
        values.put(MediaStore.MediaColumns.IS_PENDING, 1);
        Uri uri = null;
        try {
            uri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
            if (uri == null) throw new Exception("Android refused to create the file.");
            try (OutputStream out = resolver.openOutputStream(uri)) {
                if (out == null) throw new Exception("Couldn't open the file for writing.");
                out.write(bytes);
            }
            ContentValues done = new ContentValues();
            done.put(MediaStore.MediaColumns.IS_PENDING, 0);
            resolver.update(uri, done, null, null);

            // Android renames duplicates ("name (1).json"), so report the name it really used.
            String saved = name;
            try (Cursor c = resolver.query(uri, new String[]{MediaStore.MediaColumns.DISPLAY_NAME}, null, null, null)) {
                if (c != null && c.moveToFirst()) saved = c.getString(0);
            }
            JSObject result = new JSObject();
            result.put("path", relative + "/" + saved);
            call.resolve(result);
        } catch (Exception e) {
            if (uri != null) resolver.delete(uri, null, null);
            call.reject("Couldn't save the file: " + e.getMessage());
        }
    }
}
