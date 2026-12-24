package com.tenaceiq.app;

import android.app.Activity;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.provider.ContactsContract.CommonDataKinds.Phone;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "TiqTeamContacts")
public class TiqTeamContacts extends Plugin {
    @PluginMethod
    public void pick(PluginCall call) {
        // Ask for a selected phone number only. No address book permission or background sync.
        Intent intent = new Intent(Intent.ACTION_PICK).setType(Phone.CONTENT_TYPE);
        try {
            startActivityForResult(call, intent, "contactSelected");
        } catch (RuntimeException error) {
            call.reject("Contact picker unavailable");
        }
    }

    @ActivityCallback
    private void contactSelected(PluginCall call, ActivityResult result) {
        if (call == null) return;
        JSObject response = new JSObject();
        JSArray contacts = new JSArray();
        response.put("contacts", contacts);
        if (result.getResultCode() != Activity.RESULT_OK) {
            call.resolve(response);
            return;
        }
        Uri uri = result.getData() == null ? null : result.getData().getData();
        if (uri == null || !"content".equals(uri.getScheme())) {
            call.reject("Contact unavailable");
            return;
        }
        try (Cursor cursor = getContext().getContentResolver().query(uri,
                new String[]{Phone.DISPLAY_NAME, Phone.NUMBER}, null, null, null)) {
            if (cursor == null || !cursor.moveToFirst()) {
                call.reject("Contact unavailable");
                return;
            }
            JSObject player = new JSObject();
            player.put("name", cursor.getString(0));
            player.put("tel", new JSArray().put(cursor.getString(1)));
            contacts.put(player);
            call.resolve(response);
        } catch (RuntimeException error) {
            call.reject("Contact unavailable");
        }
    }

    @PluginMethod
    public void draftText(PluginCall call) {
        String phone = call.getString("phone");
        String message = call.getString("message");
        if (phone == null || message == null) {
            call.reject("Recipient and message required");
            return;
        }
        Intent draft = new Intent(Intent.ACTION_SENDTO, Uri.fromParts("smsto", phone, null));
        draft.putExtra("sms_body", message);
        try {
            getActivity().startActivity(draft);
            call.resolve();
        } catch (RuntimeException error) {
            call.reject("Use Share instead");
        }
    }
}
