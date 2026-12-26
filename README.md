# Anne Terliği 3D

Tarayıcıda oynanan 3D saklambaç. Anne evde terlikleri toplar, saklanan çocukları bulur ve terliği fırlatır.

**Oyna:** https://ahmeturganci.github.io/anne-terligi-3d/

- **Tek kişilik:** altı seviye, çocukları bilgisayar oynar.
- **Online:** bir kişi oda kurar ve dört harfli kodu ya da bağlantıyı gönderir (en çok 5 kişi). Oyun başlayınca anne rastgele seçilir, diğer herkes saklanan bir çocuk olur.

Kontroller: WASD yürü, fare bak, Shift koş, boşluk zıpla. Anne: tık ya da F ile fırlat. Çocuk: C ile çömel ya da yakındaki saklanma yerine gir, E ya da tık ile birkaç saniyelik kalkanı kaldır. Telefonda ekrandaki düğmeler.

Online oyunda beş ayrı terlik vardır (ev terliği, parmak arası, ponponlu, banyo terliği, takunya) ve her biri farklı uçar. Vurulan çocuk birkaç saniye vurulamaz ve hızlı koşar.

## Nasıl çalışır

Derleme adımı yok: düz HTML ve JavaScript, çizim için [Three.js](https://threejs.org).

Online oyun için kendi sunucumuz yok. Bir odadaki sayfalar, herkese açık ücretsiz bir mesaj sunucusunun (HiveMQ, web socket üzerinden MQTT) tek bir konusu üzerinden konuşur; [MQTT.js](https://github.com/mqttjs/MQTT.js) kullanılır. Odayı kuran sayfa oyuncu listesini tutar ve oyunu başlatır. Bu sunucu herkese açıktır: oda kodunu bilen herkes mesajları görebilir, o yüzden yalnızca takma ad kullanın.

```
js/world.js   evin planı, eşyalar, yürünebilir alan
js/models.js  çizilen her şey
js/game.js    kurallar
js/net.js     online odalar
js/main.js    sayfa: çizim, ses, kontroller, menüler
```

Yerelde çalıştırmak: `python3 -m http.server` ve `http://localhost:8000`. Kural testi: `node test.js`.

Yazı tipi Baloo 2, SIL Open Font License ile (`fonts/OFL.txt`).
