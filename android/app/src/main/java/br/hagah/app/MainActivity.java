package br.hagah.app;

import android.app.Activity;
import android.os.Bundle;
import android.widget.TextView;

/** Esqueleto do APK: a leitura completa entra a partir do Space piloto.
 *  O app lê catalogo-mestre.json do Drive e baixa módulos sob demanda
 *  (contrato em docs/DRIVE-APK.md). BLIVRE+ONBV virão embutidos. */
public class MainActivity extends Activity {
    @Override protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        TextView t = new TextView(this);
        t.setText("Bíblia Hagah\nהגה — meditar na Palavra (Josué 1:8)");
        t.setTextSize(20);
        t.setPadding(48, 48, 48, 48);
        setContentView(t);
    }
}
