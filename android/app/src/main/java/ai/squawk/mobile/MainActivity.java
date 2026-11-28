package ai.squawk.mobile;

import android.os.Bundle;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(ApkInstallerPlugin.class); // in-app updates
        registerPlugin(FileSaverPlugin.class);    // exports into Downloads subfolders
        super.onCreate(savedInstanceState);
    }
}
