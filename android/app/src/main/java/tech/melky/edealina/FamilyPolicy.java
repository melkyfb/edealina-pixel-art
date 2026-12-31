package tech.melky.edealina;
final class FamilyPolicy {
    static final String ROOT="https://melky.tech/edealina-pixel-art/android-family/";
    static final String GAME=ROOT+"index.html", CREDITS=ROOT+"credits.html";
    static final String API="https://edealina-multiplayer.vercel.app/api/multiplayer";
    private FamilyPolicy(){}
    static String localAsset(String method,String url){
        if(!"GET".equals(method))return null;
        if(GAME.equals(url))return "index.html";
        if(CREDITS.equals(url))return "credits.html";
        return null;
    }
    static boolean allowNetwork(boolean adultApproved,String method,String url){
        return adultApproved && API.equals(url) && ("POST".equals(method)||"OPTIONS".equals(method));
    }
}
