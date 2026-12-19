"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Bar, BarChart, CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { X } from "lucide-react";
import { mezunAkademikGecmis } from "@/app/dashboard/mezun-actions";
import { donemSec, gruplandir, net, okulYili, sinavGrubu, soruOzeti, topla, type Gecmis } from "@/lib/mezun-akademik";
import { GOREV_DURUMU_ETIKET, GOREV_TURU_ETIKET, HAKIMIYET_SEVIYESI_ETIKET, VERIMLILIK_ETIKET } from "@/lib/types";
import { BG0, BG1, BG1_ALT, BORDER, MINT, MINT_BG, TEXT, TEXT_MUTED } from "@/lib/theme";

const sayi = (n: number) => n.toLocaleString("tr-TR", { maximumFractionDigits: 2 });
const yuzde = (n: number | null) => n == null ? "—" : "%" + sayi(n);
const gun = (t: string) => t.split("-").reverse().join(".");
const ay = (x: { tarih: string }) => x.tarih.slice(0,7);
const sure = (x: { sure_dakika: number | null }) => x.sure_dakika ?? 0;
const saat = (dakika: number) => Math.floor(dakika/60) + " sa " + dakika%60 + " dk";
const kutu = { background: BG1, border: "1px solid " + BORDER, color: TEXT };
const sekmeler = ["Denemeler", "Yazılılar", "Çalışma", "Görevler", "Öz değerlendirme"];
type Donem = ReturnType<typeof donemSec>;

function Kart({ baslik, children }: { baslik: string; children: ReactNode }) {
  return <section className="min-w-0 rounded-2xl p-4 space-y-3" style={kutu}>
    <h3 className="text-sm font-bold">{baslik}</h3>{children}
  </section>;
}

function Sec({ ad, deger, liste, degis, tum }: { ad: string; deger: string; liste: string[]; degis: (x: string) => void; tum?: string }) {
  return <label className="grid gap-1 text-xs font-semibold min-w-0">{ad}
    <select className="max-w-full rounded-xl p-2" style={kutu} value={deger} onChange={e => degis(e.target.value)}>
      {tum && <option value="">{tum}</option>}{liste.map(x => <option key={x} value={x}>{x}</option>)}
    </select>
  </label>;
}

function Ozet({ liste }: { liste: [string, ReactNode][] }) {
  return <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">{liste.map(([ad,v]) =>
    <div className="rounded-xl p-3" style={kutu} key={ad}><dt style={{color: TEXT_MUTED}}>{ad}</dt>
      <dd className="mt-1 text-base font-bold tabular-nums">{v}</dd></div>)}</dl>;
}

function Tablo({ baslik, kolon, satir }: { baslik: string; kolon: string[]; satir: ReactNode[][] }) {
  const [sayfa, git] = useState(0);
  if (!satir.length) return null;
  const son = Math.ceil(satir.length / 15) - 1;
  const no = Math.min(sayfa,son);
  return <Kart baslik={baslik + " · " + satir.length}>
    <div className="overflow-x-auto"><table aria-label={baslik} className="w-full text-left text-xs tabular-nums">
      <thead style={{background: BG1_ALT}}><tr>{kolon.map(k => <th scope="col" className="p-2 whitespace-nowrap" key={k}>{k}</th>)}</tr></thead>
      <tbody>{satir.slice(no*15,no*15+15).map((r,i) => <tr key={i} style={{borderBottom: "1px solid " + BORDER}}>
        {r.map((v,j) => <td key={j} className="p-2">{v ?? "—"}</td>)}</tr>)}</tbody>
    </table></div>
    {son > 0 && <div className="flex justify-end items-center gap-3">
      <button type="button" className="p-2 disabled:opacity-40" disabled={!no} onClick={() => git(no-1)}>Önceki</button>
      {no+1} / {son+1}
      <button type="button" className="p-2 disabled:opacity-40" disabled={no === son} onClick={() => git(no+1)}>Sonraki</button>
    </div>}
  </Kart>;
}

function Grafik({ ad, birim, veri, cubuk, hedef }: { ad: string; birim: string; veri: [string,number][]; cubuk?: boolean; hedef?: number | null }) {
  if (!veri.length) return null;
  const data = veri.map(([etiket,deger]) => ({ etiket, deger: Math.round(deger*100)/100 }));
  const eksenler = <>
    <CartesianGrid vertical={false} stroke={BORDER} strokeDasharray="4 4"/>
    <XAxis dataKey="etiket" tick={{fill: TEXT_MUTED,fontSize: 10}} minTickGap={24} tickLine={false}/>
    <YAxis width={45} tick={{fill: TEXT_MUTED,fontSize: 10}} tickLine={false} axisLine={false}/>
    <Tooltip contentStyle={{...kutu,borderRadius: 12}} itemStyle={{color:TEXT}} cursor={{stroke: TEXT_MUTED,fill: MINT_BG}}/>
    {hedef != null && <ReferenceLine y={hedef} stroke={TEXT_MUTED} strokeDasharray="5 4" ifOverflow="extendDomain"/>}
  </>;
  return <Kart baslik={ad}>
    {hedef != null && <p style={{color:TEXT_MUTED}}>Kesikli çizgi kayıtlı hedefi gösterir ({sayi(hedef)} net).</p>}
    <div className="h-56 min-w-0" role="img" aria-label={ad + ", " + veri.length + " değer"}>
      <ResponsiveContainer width="100%" height="100%">
        {cubuk ? <BarChart data={data}>{eksenler}<Bar name={birim} dataKey="deger" fill={MINT} maxBarSize={38} radius={[5,5,0,0]} isAnimationActive={false}/></BarChart>
          : <LineChart data={data} margin={{top:10,right:18,left:0,bottom:0}}>{eksenler}
            <Line name={birim} dataKey="deger" type="linear" stroke={MINT} strokeWidth={2.5} dot={{r:data.length>50 ? 1 : 3}} isAnimationActive={false}/>
          </LineChart>}
      </ResponsiveContainer>
    </div>
  </Kart>;
}

function Denemeler({ d, hedef }: { d: Donem; hedef: Gecmis["hedef"] }) {
  const gruplar = gruplandir(d.denemeler.slice().reverse(),sinavGrubu).map(([k,v]) => [k,v.reverse()] as const);
  const [tur, sec] = useState(gruplar[0]?.[0] ?? "");
  const [ders, filtre] = useState("");
  const a = gruplar.find(([k]) => k === tur)?.[1] ?? [];
  const dersler = [...new Set(a.flatMap(x => x.deneme_ders_sonuclari.map(y => y.ders)))].sort();
  const veri = a.flatMap(x => {
    const n = net(x,ders);
    const s = x.deneme_ders_sonuclari.filter(y => !ders || y.ders === ders);
    return n === null ? [] : [{...x,n,dogru:topla(s,y=>y.dogru),yanlis:topla(s,y=>y.yanlis)}];
  });
  const kayitli = ders ? null : tur === "TYT" ? hedef?.hedef_net_tyt : tur === "AYT" ? hedef?.hedef_net_ayt : null;
  const dersOrtalamalari = dersler.flatMap(k => {
    const kayitlar = a.flatMap(x => {
      const n = net(x,k);
      return n === null ? [] : [n];
    });
    return kayitlar.length ? [{ders:k,adet:kayitlar.length,ortalama:topla(kayitlar,n=>n)/kayitlar.length,son:kayitlar[kayitlar.length-1]}] : [];
  });
  const kazanim = gruplandir(a.flatMap(x => x.deneme_kazanim_sonuclari).filter(y => !ders || y.ders === ders), y => y.ders + " · " + y.kazanim_metni)
    .map(([k,s]) => ({k, soru:topla(s,y=>y.soru), dogru:topla(s,y=>y.dogru), yanlis:topla(s,y=>y.yanlis)})).sort((a,b) => b.yanlis-a.yanlis);
  if (!a.length) return <p>Bu dönemde deneme kaydı yok.</p>;
  return <>
    <div className="flex flex-wrap gap-3">
      <Sec ad="Sınav türü" deger={tur} liste={gruplar.map(g=>g[0])} degis={v=>{sec(v);filtre("");}}/>
      <Sec ad="Ders" deger={ders} liste={dersler} degis={filtre} tum="Tüm dersler"/>
    </div>
    {veri.length ? <>
      <Ozet liste={[["Deneme",veri.length],["Ortalama net",sayi(topla(veri,x=>x.n)/veri.length)],["En yüksek net",sayi(Math.max(...veri.map(x=>x.n)))],["İlkten sona fark",veri.length>1 ? sayi(veri[veri.length-1].n-veri[0].n) : "—"]]}/>
      <Grafik ad={tur + " · " + (ders || "Toplam") + " net gelişimi"} birim="Net" veri={veri.map(x=>[gun(x.tarih),x.n])} hedef={kayitli}/>
      {!ders && dersOrtalamalari.length > 1 && <>
        <Grafik ad="Derslere göre ortalama net" birim="Net" cubuk veri={dersOrtalamalari.map(s=>[s.ders,s.ortalama])}/>
        <Tablo key={"ders"+tur} baslik="Ders özeti" kolon={["Ders","Deneme","Ortalama net","Son net"]} satir={dersOrtalamalari.map(s=>[s.ders,s.adet,sayi(s.ortalama),sayi(s.son)])}/>
      </>}
      <Tablo key={tur+ders} baslik="Deneme sonuçları" kolon={["Tarih","Yayınevi","Doğru","Yanlış","Net","Sınav (dk)"]} satir={veri.slice().reverse().map(x=>[gun(x.tarih),x.yayinevi,x.dogru,x.yanlis,sayi(x.n),x.sure_dakika])}/>
    </> : <p>Bu seçim için net hesaplanabilecek ders sonucu yok.</p>}
    <Tablo key={"k"+tur+ders} baslik="Kazanımlar · en çok yanlış yapılanlar önce" kolon={["Ders ve kazanım","Soru","Doğru","Yanlış","Boş"]} satir={kazanim.map(x=>[x.k,x.soru,x.dogru,x.yanlis,Math.max(0,x.soru-x.dogru-x.yanlis)])}/>
  </>;
}

function Yazililar({d}:{d:Donem}) {
  const [ders,sec] = useState("");
  const gruplar = gruplandir(d.yazililar,x=>x.ders);
  const a = d.yazililar.filter(x=>!ders || ders===x.ders);
  if (!a.length) return <p>Bu dönemde yazılı sonucu yok.</p>;
  return <>
    <Sec ad="Ders" deger={ders} liste={gruplar.map(x=>x[0])} tum="Tüm dersler" degis={sec}/>
    {ders ? <Grafik ad={ders+" · yazılı puanları"} birim="Puan" veri={a.map(x=>[gun(x.tarih),x.puan])}/>
      : <Grafik ad="Derslere göre ortalama yazılı puanı" birim="Ortalama" cubuk veri={gruplar.map(([k,v])=>[k,topla(v,x=>x.puan)/v.length])}/>}
    <Tablo key={ders} baslik="Yazılı sonuçları" kolon={["Tarih","Ders","Sınav","Puan"]} satir={a.slice().reverse().map(x=>[gun(x.tarih),x.ders,x.ad,sayi(x.puan)])}/>
  </>;
}

function Calismalar({d}:{d:Donem}) {
  const [ders,sec] = useState("");
  const tum = [...d.sorular,...d.konular].sort((a,b)=>a.tarih.localeCompare(b.tarih));
  const a = tum.filter(x=>!ders || x.ders===ders);
  const sorular = d.sorular.filter(x=>!ders || x.ders===ders);
  const o = soruOzeti(sorular);
  if (!tum.length) return <p>Bu dönemde soru veya konu çalışması kaydı yok.</p>;
  return <>
    <Sec ad="Ders" deger={ders} liste={[...new Set(tum.map(x=>x.ders))].sort()} tum="Tüm dersler" degis={sec}/>
    <Ozet liste={[["Çalışılan gün",new Set(a.map(x=>x.tarih)).size],["Soru ve konu süresi",saat(topla(a,sure))],["Toplam soru",sayi(o.sayi)],["Yanıtlananlarda doğru",yuzde(o.oran)]]}/>
    <p style={{color:TEXT_MUTED}}>Süreler yalnızca kayıtlı soru ve konu çalışmalarını kapsar. Deneme süreleri ayrı gösterilir.</p>
    <div className="grid gap-3 md:grid-cols-2">
      <Grafik ad="Aylık çalışma süresi (saat)" birim="Saat" cubuk veri={gruplandir(a,ay).map(([k,v])=>[k,topla(v,sure)/60])}/>
      <Grafik ad="Aylık soru sayısı" birim="Soru" cubuk veri={gruplandir(sorular,ay).map(([k,v])=>[k,soruOzeti(v).sayi])}/>
    </div>
    <Tablo key={ders} baslik={ders ? "Konu dağılımı" : "Ders dağılımı"} kolon={[ders?"Konu":"Ders","Süre","Doğru","Yanlış","Boş","Doğruluk"]}
      satir={gruplandir(a,x=>ders ? x.konu || "Belirtilmemiş" : x.ders).map(([k,v])=>{
        const s=soruOzeti(v.filter((x): x is Gecmis["sorular"][number] => "dogru" in x));
        return [k,saat(topla(v,sure)),s.dogru,s.yanlis,s.bos,yuzde(s.oran)];
      })}/>
    <Tablo key={"gun"+ders} baslik="Çalışma günlüğü" kolon={["Tarih","Ders","Konu","Tür","Dakika"]} satir={a.slice().reverse().map(x=>[gun(x.tarih),x.ders,x.konu,"dogru" in x ? "Soru" : "Konu",x.sure_dakika])}/>
  </>;
}

function Gorevler({d}:{d:Donem}) {
  const a=d.gorevler;
  if (!a.length) return <p>Bu dönemde görev kaydı yok.</p>;
  const bitti = (v:typeof a) => v.filter(g=>g.durum==="tamamlandi").length;
  return <>
    <Ozet liste={[["Atanan",a.length],["Tamamlanan",bitti(a)],["Bekleyen",a.filter(g=>g.durum==="bekliyor").length],["Tamamlama",yuzde(100*bitti(a)/a.length)]]}/>
    <Grafik ad="Aylık görev tamamlama oranı (%)" birim="Yüzde" cubuk veri={gruplandir(a,ay).map(([k,v])=>[k,100*bitti(v)/v.length])}/>
    <Tablo baslik="Geçmiş çalışma programı ve görevler" kolon={["Tarih","Tür","Ders","Konu","Hedef soru","Hedef dk","Durum"]}
      satir={a.slice().reverse().map(g=>[gun(g.tarih),GOREV_TURU_ETIKET[g.tur],g.ders,g.konu,g.hedef_soru_sayisi,g.hedef_dakika,GOREV_DURUMU_ETIKET[g.durum]])}/>
  </>;
}

function Beyanlar({d}:{d:Donem}) {
  if (!d.hakimiyet.length && !d.verim.length) return <p>Bu dönemde öz değerlendirme kaydı yok.</p>;
  return <>
    <p>Öğrencinin kendi değerlendirmeleridir. Her konu için yalnızca son beyan, güncellendiği yılda gösterilir.</p>
    <div className="grid gap-3 md:grid-cols-2">
      <Grafik ad="Konu hâkimiyeti" birim="Konu" cubuk veri={gruplandir(d.hakimiyet,x=>HAKIMIYET_SEVIYESI_ETIKET[x.hakimiyet_seviyesi]).map(([k,v])=>[k,v.length])}/>
      <Grafik ad="Haftalık verimlilik dağılımı" birim="Kayıt" cubuk veri={gruplandir(d.verim,x=>VERIMLILIK_ETIKET[x.duzey]).map(([k,v])=>[k,v.length])}/>
    </div>
    <Tablo baslik="Son konu beyanları" kolon={["Tarih","Ders","Konu","Düzey"]} satir={d.hakimiyet.slice().reverse().map(x=>[gun(x.tarih),x.ders,x.konu,HAKIMIYET_SEVIYESI_ETIKET[x.hakimiyet_seviyesi]])}/>
    <Tablo baslik="Haftalık değerlendirmeler" kolon={["Tarih","Verimlilik"]} satir={d.verim.slice().reverse().map(x=>[gun(x.tarih),VERIMLILIK_ETIKET[x.duzey]])}/>
  </>;
}

function Rapor({v}:{v:Gecmis}) {
  const [yil,sec] = useState("");
  const [sekme,ac] = useState<number | null>(null);
  const yillar = [...new Set([...v.denemeler,...v.yazililar,...v.sorular,...v.konular,...v.gorevler,...v.hakimiyet,...v.verim].map(x=>okulYili(x.tarih)))].sort().reverse();
  const d=donemSec(v,yil);
  const adet=[d.denemeler.length,d.yazililar.length,d.sorular.length+d.konular.length,d.gorevler.length,d.hakimiyet.length+d.verim.length];
  const i=sekme ?? adet.findIndex(n=>n>0);
  return <>
    <div className="flex flex-wrap items-center justify-between gap-3">
      <Sec ad="Eğitim yılı" liste={yillar} deger={yil} degis={x=>{sec(x);ac(null);}} tum="Tüm yıllar"/>
      <div>{v.hedef?.ayt_alan} {v.hedef?.hedef_bolum && <strong> · Hedef bölüm — {v.hedef.hedef_bolum}</strong>}</div>
    </div>
    {i<0 ? <p>Bu öğrenci için kayıtlı akademik veri bulunamadı.</p> : <>
      <nav aria-label="Akademik kayıtlar" className="flex flex-wrap gap-2">
        {sekmeler.map((ad,j)=><button key={ad} type="button" aria-pressed={i===j} onClick={()=>ac(j)}
          className="rounded-xl px-3 py-2 font-semibold" style={{...kutu,...(i===j ? {background:MINT_BG,borderColor:MINT} : {})}}>{ad} · {adet[j]}</button>)}
      </nav>
      <div className="space-y-3" key={yil+i}>
        {i===0 ? <Denemeler d={d} hedef={v.hedef}/> : i===1 ? <Yazililar d={d}/> : i===2 ? <Calismalar d={d}/> : i===3 ? <Gorevler d={d}/> : <Beyanlar d={d}/>}
      </div>
    </>}
  </>;
}

export default function AkademikGecmis({ id, ad, kapat }: { id: string; ad: string; kapat: () => void }) {
  const ref=useRef<HTMLDialogElement>(null);
  const [sonuc,yaz]=useState<Awaited<ReturnType<typeof mezunAkademikGecmis>> | null>(null);
  useEffect(()=>{
    const el=ref.current!;
    el.showModal();
    let gecerli=true;
    mezunAkademikGecmis(id).then(r=>{if(gecerli) yaz(r);}).catch(()=>{if(gecerli) yaz({error:"Bağlantı kurulamadı. Lütfen tekrar deneyin."});});
    return ()=>{gecerli=false;el.close();};
  },[id]);
  return <dialog ref={ref} aria-labelledby="akademik-baslik" onCancel={kapat}
    className="m-auto w-[96vw] max-w-5xl max-h-[90dvh] rounded-3xl p-0 backdrop:bg-black/60 text-xs" style={{background:BG0,color:TEXT}}>
    <header className="sticky top-0 z-10 flex justify-between items-center gap-3 p-4 sm:px-6" style={kutu}>
      <div><p style={{color:TEXT_MUTED}}>Akademik Geçmiş</p><h2 className="text-lg font-bold" id="akademik-baslik">{ad}</h2></div>
      <button type="button" onClick={kapat} aria-label="Akademik geçmişi kapat" className="p-2 rounded-full" style={{background:BG1_ALT}}><X size={18}/></button>
    </header>
    <div className="p-4 sm:p-6 space-y-4">
      {!sonuc ? <p role="status">Akademik kayıtlar yükleniyor…</p> : sonuc.error!==null ? <p role="alert">{sonuc.error}</p> : <Rapor v={sonuc.veri}/>}
    </div>
  </dialog>;
}
