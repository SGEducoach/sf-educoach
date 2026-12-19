import { describe, expect, it } from "vitest";
import { donemSec, net, okulYili, sinavGrubu, soruOzeti, type Deneme, type Gecmis } from "./mezun-akademik";

const sinav: Deneme = {
  tarih:"2025-09-01", tur:"TYT", yayinevi:null, sure_dakika:120, deneme_kazanim_sonuclari:[],
  deneme_ders_sonuclari:[{ders:"Türkçe",dogru:30,yanlis:8},{ders:"Matematik",dogru:0,yanlis:4}],
};
describe("Mezun akademik geçmişi",()=>{
  it("negatif neti, eksik dersi ve LGS katsayısını ayırır",()=>{
    expect(net(sinav)).toBe(27);
    expect(net(sinav,"Matematik")).toBe(-1);
    expect(net(sinav,"Fizik")).toBeNull();
    expect(net({...sinav,tur:"LGS"})).toBe(26);
  });
  it("ayrı branşları karşılaştırmaz",()=>{
    const brans = {...sinav,tur:"BRANS"};
    expect(sinavGrubu({...brans,deneme_ders_sonuclari:brans.deneme_ders_sonuclari.slice(0,1)})).toBe("Branş · Türkçe");
    expect(sinavGrubu(sinav)).toBe("TYT");
  });
  it("boşları toplam soruya ekler, doğruluğu yalnızca yanıtlardan hesaplar",()=>{
    const s = {ders:"Fen",konu:null,sure_dakika:20,tarih:"2026-02-01",dogru:6,yanlis:2,bos:2};
    expect(soruOzeti([s]).oran).toBe(75);
    expect(soruOzeti([s]).sayi).toBe(10);
    expect(soruOzeti([]).oran).toBeNull();
  });
  it("eğitim yılı sınırında doğru filtreler ve 60 denemeyle sınırlamaz",()=>{
    expect(okulYili("2025-08-31")).toBe("2024–2025");
    const v: Gecmis = { denemeler:[...Array<Deneme>(81).fill(sinav),{...sinav,tarih:"2025-08-31"}],
      sorular:[],konular:[],gorevler:[],yazililar:[],hakimiyet:[],verim:[],hedef:null };
    expect(donemSec(v,"2025–2026").denemeler.length).toBe(81);
    expect(donemSec(v,"").denemeler[0].tarih).toBe("2025-08-31");
  });
});
