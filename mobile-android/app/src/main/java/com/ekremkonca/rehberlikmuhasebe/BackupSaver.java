package com.ekremkonca.rehberlikmuhasebe;

import android.content.ContentResolver;
import android.content.ContentUris;
import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;

import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

/**
 * Writes the weekly backup file outside the app, into Download/RehberlikMuhasebe,
 * so a copy survives even if the server data or the app is lost. Keeps the
 * newest {@link #KEEP} files of its own and removes older ones.
 */
final class BackupSaver {
    private static final String FOLDER = "RehberlikMuhasebe";
    private static final int KEEP = 8;

    private BackupSaver() {}

    /** Returns a human-readable location on success, "" on failure. */
    static String save(Context context, String fileName, String base64) {
        String name = safeName(fileName);
        if (name.isEmpty() || base64 == null || base64.isEmpty()) return "";
        byte[] bytes;
        try {
            bytes = Base64.decode(base64, Base64.DEFAULT);
        } catch (IllegalArgumentException invalid) {
            return "";
        }
        try {
            if (Build.VERSION.SDK_INT >= 29) return saveMediaStore(context, name, bytes);
            return saveAppFolder(context, name, bytes);
        } catch (Exception failed) {
            return "";
        }
    }

    private static String safeName(String fileName) {
        String name = fileName == null ? "" : fileName.replaceAll("[^A-Za-z0-9._-]", "_");
        if (!name.endsWith(".json")) return "";
        return name.length() > 80 ? name.substring(name.length() - 80) : name;
    }

    @android.annotation.TargetApi(29)
    private static String saveMediaStore(Context context, String name, byte[] bytes) throws Exception {
        ContentResolver resolver = context.getContentResolver();
        String relative = Environment.DIRECTORY_DOWNLOADS + "/" + FOLDER + "/";
        ContentValues values = new ContentValues();
        values.put(MediaStore.MediaColumns.DISPLAY_NAME, name);
        values.put(MediaStore.MediaColumns.MIME_TYPE, "application/json");
        values.put(MediaStore.MediaColumns.RELATIVE_PATH, relative);
        values.put(MediaStore.MediaColumns.IS_PENDING, 1);
        Uri collection = MediaStore.Downloads.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY);
        Uri uri = resolver.insert(collection, values);
        if (uri == null) return "";
        try (OutputStream out = resolver.openOutputStream(uri)) {
            if (out == null) throw new IllegalStateException("no stream");
            out.write(bytes);
        } catch (Exception failed) {
            resolver.delete(uri, null, null);
            throw failed;
        }
        values.clear();
        values.put(MediaStore.MediaColumns.IS_PENDING, 0);
        resolver.update(uri, values, null, null);
        pruneMediaStore(resolver, collection, relative);
        return "İndirilenler/" + FOLDER + "/" + name;
    }

    @android.annotation.TargetApi(29)
    private static void pruneMediaStore(ContentResolver resolver, Uri collection, String relative) {
        String[] projection = {MediaStore.MediaColumns._ID};
        String selection = MediaStore.MediaColumns.RELATIVE_PATH + "=? AND " + MediaStore.MediaColumns.DISPLAY_NAME + " LIKE ?";
        String[] args = {relative, "Muhasebe-Haftalik-Yedek-%"};
        try (Cursor cursor = resolver.query(collection, projection, selection, args, MediaStore.MediaColumns.DATE_ADDED + " DESC")) {
            if (cursor == null) return;
            int index = 0;
            while (cursor.moveToNext()) {
                if (index++ < KEEP) continue;
                long id = cursor.getLong(0);
                try {
                    resolver.delete(ContentUris.withAppendedId(collection, id), null, null);
                } catch (Exception ignored) {
                    // Not ours (or already gone): leave it.
                }
            }
        } catch (Exception ignored) {
            // Pruning is best effort.
        }
    }

    // Android 7–9: the app's own Download folder (no storage permission needed).
    private static String saveAppFolder(Context context, String name, byte[] bytes) throws Exception {
        File base = context.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS);
        if (base == null) return "";
        File dir = new File(base, FOLDER);
        if (!dir.isDirectory() && !dir.mkdirs()) return "";
        File file = new File(dir, name);
        try (FileOutputStream out = new FileOutputStream(file)) {
            out.write(bytes);
        }
        File[] files = dir.listFiles((d, n) -> n.startsWith("Muhasebe-Haftalik-Yedek-") && n.endsWith(".json"));
        if (files != null && files.length > KEEP) {
            List<File> list = new ArrayList<>(Arrays.asList(files));
            list.sort((a, b) -> Long.compare(b.lastModified(), a.lastModified()));
            for (int i = KEEP; i < list.size(); i++) list.get(i).delete();
        }
        return file.getAbsolutePath();
    }
}
