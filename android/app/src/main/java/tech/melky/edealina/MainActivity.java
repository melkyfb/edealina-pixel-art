package tech.melky.edealina;

import android.app.Activity;
import android.app.AlertDialog;
import android.app.KeyguardManager;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.os.Bundle;
import android.text.InputType;
import android.util.Base64;
import android.view.View;
import android.view.WindowInsets;
import android.webkit.*;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.FrameLayout;
import java.io.ByteArrayInputStream;
import java.io.InputStream;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.Arrays;
import java.util.Collections;
import javax.crypto.SecretKeyFactory;
import javax.crypto.spec.PBEKeySpec;

/** Local-only game shell; remote webpage/code is never loaded. */
public final class MainActivity extends Activity {
    private static final String GAME = FamilyPolicy.GAME;
    private static final String CREDITS = FamilyPolicy.CREDITS;
    private static final int ENROLL_CREDENTIAL = 81;
    private static final int PIN_ATTEMPTS = 5;
    private static final long LOCK_MS = 5 * 60 * 1000L;
    private volatile boolean onlineAllowed;
    private boolean dialogActive;
    private String pendingRoom;
    private WebView web;
    private FrameLayout root;
    private SharedPreferences prefs;

    @Override public void onCreate(Bundle saved) {
        super.onCreate(saved);
        prefs = getSharedPreferences("parental_control", MODE_PRIVATE);
        root = new FrameLayout(this);
        root.setBackgroundColor(Color.rgb(18,37,52));
        root.setOnApplyWindowInsetsListener((v, insets) -> {
            if (android.os.Build.VERSION.SDK_INT >= 30) {
                android.graphics.Insets bars = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
                v.setPadding(bars.left,bars.top,bars.right,bars.bottom);
            } else {
                v.setPadding(insets.getSystemWindowInsetLeft(),insets.getSystemWindowInsetTop(),insets.getSystemWindowInsetRight(),insets.getSystemWindowInsetBottom());
            }
            return insets;
        });
        setContentView(root);
        openGame();
    }
    private void openGame() {
        root.removeAllViews();
        web = new WebView(this);
        root.addView(web, new FrameLayout.LayoutParams(-1,-1));
        WebView.setWebContentsDebuggingEnabled(false);
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setGeolocationEnabled(false);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setJavaScriptCanOpenWindowsAutomatically(false);
        settings.setSupportMultipleWindows(false);
        settings.setMediaPlaybackRequiresUserGesture(true);
        CookieManager.getInstance().setAcceptCookie(false);
        CookieManager.getInstance().setAcceptThirdPartyCookies(web,false);
        web.addJavascriptInterface(new FamilyControl(), "FamilyControl");
        web.setWebChromeClient(new WebChromeClient() {
            @Override public void onGeolocationPermissionsShowPrompt(String origin, GeolocationPermissions.Callback cb) { cb.invoke(origin,false,false); }
            @Override public void onPermissionRequest(PermissionRequest r) { r.deny(); }
            @Override public boolean onCreateWindow(WebView w, boolean d, boolean gesture, android.os.Message result) { return false; }
        });
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
                String url=req.getUrl().toString();
                if (!req.isForMainFrame() || (!GAME.equals(url)&&!CREDITS.equals(url))) return true;
                if(CREDITS.equals(url)) lockOnline();
                return false;
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest req) {
                String url=req.getUrl().toString(),method=req.getMethod();
                String assetName=FamilyPolicy.localAsset(method,url);
                if(assetName!=null)return asset(assetName);
                return FamilyPolicy.allowNetwork(onlineAllowed,method,url)?null:blocked();
            }
            @Override public void onReceivedSslError(WebView view, SslErrorHandler handler, android.net.http.SslError error) { handler.cancel(); }
            @Override public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
                onlineAllowed=false;root.removeView(view);view.destroy();web=null;
                new AlertDialog.Builder(MainActivity.this).setTitle("O jogo foi interrompido")
                    .setMessage("Seu progresso solo foi salvo quando possível. Abra o jogo novamente.")
                    .setPositiveButton("Reabrir",(d,w)->openGame()).setNegativeButton("Sair",(d,w)->finish()).setCancelable(false).show();
                return true;
            }
        });
        web.loadUrl(GAME);
    }
    private WebResourceResponse asset(String name) {
        try {
            InputStream input=getAssets().open(name);
            return new WebResourceResponse("text/html","UTF-8",200,"OK",Collections.singletonMap("Cache-Control","no-store"),input);
        } catch(Exception e) { return blocked(); }
    }
    private WebResourceResponse blocked() {
        return new WebResourceResponse("text/plain","UTF-8",403,"Forbidden",Collections.emptyMap(),new ByteArrayInputStream(new byte[0]));
    }
    private boolean gameVisible() {return web!=null && GAME.equals(web.getUrl());}
    private void sendAccess(boolean allowed) {
        dialogActive=false;pendingRoom=null;onlineAllowed=allowed;
        if(gameVisible()) web.evaluateJavascript("window.dispatchEvent(new CustomEvent('familyaccess',{detail:"+allowed+"}))",null);
    }
    private void lockOnline() {
        boolean wasAllowed=onlineAllowed;onlineAllowed=false;
        if(wasAllowed && gameVisible()) web.evaluateJavascript("window.dispatchEvent(new Event('familylock'))",null);
    }
    public final class FamilyControl {
        @JavascriptInterface public boolean isAllowed() { return onlineAllowed; }
        @JavascriptInterface public void requestAccess(String room) {
            if(room==null || !room.matches("(?:[A-Z0-9]{6})?"))return;
            runOnUiThread(()->requestParent(room));
        }
        @JavascriptInterface public void revoke() { onlineAllowed=false; }
    }
    private void requestParent(String room) {
        if(!gameVisible() || dialogActive || onlineAllowed || isFinishing()) return;
        dialogActive=true;pendingRoom=room;
        if(!prefs.contains("pin_hash")) {
            KeyguardManager keyguard=(KeyguardManager)getSystemService(KEYGUARD_SERVICE);
            if(keyguard==null || !keyguard.isDeviceSecure()) {
                new AlertDialog.Builder(this).setTitle("Responsável: configure o bloqueio do Android")
                    .setMessage("Para configurar o PIN dos responsáveis, este aparelho precisa de senha, padrão ou PIN de desbloqueio. O modo solo continua disponível.")
                    .setPositiveButton("Entendi",(d,w)->sendAccess(false)).setOnCancelListener(d->sendAccess(false)).show();return;
            }
            Intent intent=keyguard.createConfirmDeviceCredentialIntent("Configuração pelos responsáveis","Confirme o bloqueio do aparelho antes de criar seu PIN exclusivo.");
            if(intent==null){sendAccess(false);return;}
            try{startActivityForResult(intent,ENROLL_CREDENTIAL);}catch(Exception e){sendAccess(false);}
        }else showPin(false);
    }
    @Override protected void onActivityResult(int request,int result,Intent data) {
        super.onActivityResult(request,result,data);
        if(request==ENROLL_CREDENTIAL){
            if(result==RESULT_OK && dialogActive && gameVisible())showPin(true);else sendAccess(false);
        }
    }
    private EditText pinInput(String hint){
        EditText field=new EditText(this);
        field.setHint(hint);field.setSingleLine(true);
        field.setInputType(InputType.TYPE_CLASS_NUMBER|InputType.TYPE_NUMBER_VARIATION_PASSWORD);
        field.setFilters(new android.text.InputFilter[]{new android.text.InputFilter.LengthFilter(12)});
        field.setImportantForAutofill(View.IMPORTANT_FOR_AUTOFILL_NO);
        field.setImeOptions(android.view.inputmethod.EditorInfo.IME_FLAG_NO_PERSONALIZED_LEARNING);
        return field;
    }
    private void showPin(boolean enroll){
        long locked=prefs.getLong("lock_until",0);
        if(locked>System.currentTimeMillis()){
            new AlertDialog.Builder(this).setTitle("Aguarde para tentar novamente")
                .setMessage("Limite de tentativas atingido. O modo solo continua disponível.")
                .setPositiveButton("OK",(d,w)->sendAccess(false)).setOnCancelListener(d->sendAccess(false)).show();return;
        }
        LinearLayout box=new LinearLayout(this);box.setOrientation(LinearLayout.VERTICAL);int pad=(int)(20*getResources().getDisplayMetrics().density);box.setPadding(pad,0,pad,0);
        EditText pin=pinInput(enroll?"Crie um PIN de 6 a 12 dígitos":"PIN do responsável");
        EditText confirmation=pinInput("Repita o PIN");
        box.addView(pin);if(enroll)box.addView(confirmation);
        String room=pendingRoom==null||pendingRoom.isEmpty()?"Criar uma nova sala privada":"Entrar na sala "+pendingRoom;
        String message=room+". Somente pessoas de confiança devem receber o código. Posição virtual e mensagens prontas são compartilhadas. ";
        if(enroll)message+="Escolha um PIN diferente do desbloqueio e não o informe à criança.";
        AlertDialog modal=new AlertDialog.Builder(this).setTitle(enroll?"Crie o PIN do responsável":"Autorizar esta sala?")
            .setMessage(message).setView(box).setNegativeButton("Cancelar",(d,w)->sendAccess(false))
            .setPositiveButton(enroll?"Criar e autorizar":"Autorizar",null).setOnCancelListener(d->sendAccess(false)).create();
        modal.setOnShowListener(d->modal.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener(v->{
            String entered=pin.getText().toString();
            if(!entered.matches("[0-9]{6,12}")){pin.setError("Use de 6 a 12 dígitos");return;}
            try{
                if(enroll){
                    if(!entered.equals(confirmation.getText().toString())){confirmation.setError("Os PINs não coincidem");return;}
                    byte[] salt=new byte[16];new SecureRandom().nextBytes(salt);
                    if (!prefs.edit().putString("pin_salt",Base64.encodeToString(salt,Base64.NO_WRAP))
                        .putString("pin_hash",Base64.encodeToString(hash(entered,salt),Base64.NO_WRAP)).putInt("failures",0).commit())throw new IllegalStateException();
                }else{
                    byte[] actual=hash(entered,Base64.decode(prefs.getString("pin_salt",""),Base64.NO_WRAP));
                    byte[] expected=Base64.decode(prefs.getString("pin_hash",""),Base64.NO_WRAP);
                    if(!MessageDigest.isEqual(actual,expected)){
                        int failures=prefs.getInt("failures",0)+1;
                        SharedPreferences.Editor changes=prefs.edit().putInt("failures",failures);
                        if(failures>=PIN_ATTEMPTS){changes.putInt("failures",0).putLong("lock_until",System.currentTimeMillis()+LOCK_MS);changes.commit();modal.dismiss();sendAccess(false);}
                        else {changes.commit();pin.setError("PIN incorreto");}
                        return;
                    }
                    prefs.edit().putInt("failures",0).remove("lock_until").apply();
                }
                pin.setText("");confirmation.setText("");modal.dismiss();sendAccess(gameVisible());
            }catch(Exception e){modal.dismiss();sendAccess(false);}
        }));
        modal.getWindow().addFlags(android.view.WindowManager.LayoutParams.FLAG_SECURE);
        modal.show();
    }
    private byte[] hash(String pin,byte[] salt)throws Exception {
        char[] chars=pin.toCharArray();
        PBEKeySpec spec=new PBEKeySpec(chars,salt,120000,256);
        try{return SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256").generateSecret(spec).getEncoded();}
        finally{spec.clearPassword();Arrays.fill(chars,'\0');}
    }
    @Override protected void onPause(){lockOnline();if(web!=null)web.onPause();super.onPause();}
    @Override protected void onResume(){super.onResume();if(web!=null)web.onResume();}
    @Override public void onBackPressed(){
        if(web!=null && CREDITS.equals(web.getUrl())){web.loadUrl(GAME);return;}
        lockOnline();super.onBackPressed();
    }
    @Override protected void onDestroy(){onlineAllowed=false;if(web!=null){web.removeJavascriptInterface("FamilyControl");root.removeView(web);web.destroy();web=null;}super.onDestroy();}
}
