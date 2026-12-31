package tech.melky.edealina;
public final class FamilyPolicyTest {
    public static void main(String[] args){
        assert "index.html".equals(FamilyPolicy.localAsset("GET",FamilyPolicy.GAME));
        assert "credits.html".equals(FamilyPolicy.localAsset("GET",FamilyPolicy.CREDITS));
        assert FamilyPolicy.localAsset("POST",FamilyPolicy.GAME)==null;
        assert FamilyPolicy.localAsset("GET",FamilyPolicy.GAME+"?x=1")==null;
        for(String method:new String[]{"GET","POST","OPTIONS","PUT","DELETE"}){
            assert !FamilyPolicy.allowNetwork(false,method,FamilyPolicy.API);
            for(String bad:new String[]{"https://melky.tech","https://api.open-meteo.com/","http://edealina-multiplayer.vercel.app/api/multiplayer",FamilyPolicy.API+"?x=1",FamilyPolicy.API+"/",FamilyPolicy.API+".evil","https://edealina-multiplayer.vercel.app.evil.invalid/api/multiplayer"})
                assert !FamilyPolicy.allowNetwork(true,method,bad);
        }
        assert FamilyPolicy.allowNetwork(true,"POST",FamilyPolicy.API);
        assert FamilyPolicy.allowNetwork(true,"OPTIONS",FamilyPolicy.API);
        assert !FamilyPolicy.allowNetwork(true,"GET",FamilyPolicy.API);
        System.out.println("PASS native network policy: default deny and exact endpoints");
    }
}
