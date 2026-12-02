package com.tenaceiq.app;

import com.android.billingclient.api.Purchase;
import org.json.JSONObject;
import org.junit.Test;
import static org.junit.Assert.*;

public class TiqGooglePurchasesTest {
    private Purchase purchase(String profile) throws Exception {
        JSONObject json=new JSONObject().put("obfuscatedAccountId", "a".repeat(64));
        if(profile!=null) json.put("obfuscatedProfileId",profile);
        return new Purchase(json.toString(),"synthetic-test-signature");
    }

    @Test public void missingProProfileUsesTheActualBillingSdkDefault() throws Exception {
        Purchase purchase=purchase(null);
        assertEquals("",purchase.getAccountIdentifiers().getObfuscatedProfileId());
        assertEquals("a".repeat(64),purchase.getAccountIdentifiers().getObfuscatedAccountId());
        assertNull(TiqGooglePurchases.profileIdentity(purchase.getAccountIdentifiers(),true));
    }

    @Test public void eventProfilesStayRequiredAndUnexpectedProProfilesStayVisible() throws Exception {
        assertEquals("",TiqGooglePurchases.profileIdentity(purchase(null).getAccountIdentifiers(),false));
        String profile="b".repeat(64);
        assertEquals(profile,TiqGooglePurchases.profileIdentity(purchase(profile).getAccountIdentifiers(),false));
        assertEquals(profile,TiqGooglePurchases.profileIdentity(purchase(profile).getAccountIdentifiers(),true));
        assertEquals(" ",TiqGooglePurchases.profileIdentity(purchase(" ").getAccountIdentifiers(),true));
    }
}
