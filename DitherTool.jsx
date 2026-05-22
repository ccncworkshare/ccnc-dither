import React, { useCallback, useEffect, useRef, useState } from "react";

/* ── design tokens ──────────────────────────────────────────────────────────── */
const C = {
  bg:    "#F4F1EA",
  bg2:   "#EDEAE1",
  black: "#000000",
  white: "#ffffff",
  muted: "#888888",
};

const B2 = `2px solid ${C.black}`;
const B1 = `1px solid ${C.black}`;

const TONAL_NAMES = ["SHADOW","DARK","MID-DARK","MIDTONE","MID-LIGHT","LIGHT","HIGHLIGHT"];

const BAYER8 = [
  [ 0,32, 8,40, 2,34,10,42],
  [48,16,56,24,50,18,58,26],
  [12,44, 4,36,14,46, 6,38],
  [60,28,52,20,62,30,54,22],
  [ 3,35,11,43, 1,33, 9,41],
  [51,19,59,27,49,17,57,25],
  [15,47, 7,39,13,45, 5,37],
  [63,31,55,23,61,29,53,21],
];

function toGray(r, g, b) { return 0.299 * r + 0.587 * g + 0.114 * b; }

/* ── primitives ─────────────────────────────────────────────────────────────── */
function RangeCtrl({ label, value, display, min, max, step, onChange }) {
  return (
    <div style={{ marginBottom: 14 }}>
      <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 6 }}>
        <span style={labelSt}>{label}</span>
        <span style={{ fontSize: 11, fontWeight: 700, letterSpacing: "0.06em" }}>{display ?? value}</span>
      </div>
      <input
        type="range" min={min} max={max} step={step} value={value}
        onChange={e => onChange(+e.target.value)}
        style={rangeSt}
      />
    </div>
  );
}

function MinMaxLabels({ left, right }) {
  return (
    <div style={{ display: "flex", justifyContent: "space-between", marginTop: 4, marginBottom: 0 }}>
      <span style={mmSt}>{left}</span>
      <span style={mmSt}>{right}</span>
    </div>
  );
}

function FourLabels({ labels }) {
  return (
    <div style={{ display: "flex", justifyContent: "space-between", marginTop: 4 }}>
      {labels.map(l => <span key={l} style={mmSt}>{l}</span>)}
    </div>
  );
}

function TglGroup({ options, value, onChange }) {
  return (
    <div style={{ display: "flex" }}>
      {options.map(opt => (
        <button
          key={opt.val}
          onClick={() => onChange(opt.val)}
          style={{
            fontFamily: "'Archivo', sans-serif", fontSize: 11, fontWeight: 800,
            letterSpacing: "0.1em", textTransform: "uppercase",
            padding: "10px 18px", border: B2, cursor: "pointer",
            background: value === opt.val ? C.black : C.bg,
            color:      value === opt.val ? C.white : C.black,
            marginLeft: opt !== options[0] ? -2 : 0,
          }}
        >
          {opt.label}
        </button>
      ))}
    </div>
  );
}

function SectionNum({ n }) {
  return (
    <span style={{ fontSize: 84, fontWeight: 900, lineHeight: 0.82, letterSpacing: "-0.04em", flexShrink: 0 }}>
      {n}
    </span>
  );
}

function SectionTitle({ children }) {
  return (
    <span style={{ fontSize: 14, fontWeight: 800, letterSpacing: "0.1em", textTransform: "uppercase", lineHeight: 1.2 }}>
      {children}
    </span>
  );
}

function SectionHead({ num, title }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 18, marginBottom: 14 }}>
      <SectionNum n={num} /><SectionTitle>{title}</SectionTitle>
    </div>
  );
}

/* ── main component ─────────────────────────────────────────────────────────── */
export default function DitherTool() {
  const canvasRef    = useRef(null);
  const fileRef      = useRef(null);
  const bulkRef      = useRef(null);
  const srcImgRef    = useRef(null);

  const [hasImage,   setHasImage]   = useState(false);
  const [isDithered, setIsDithered] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [processing, setProcessing] = useState(false);

  const [fmt,        setFmt]        = useState("original");
  const [gridRes,    setGridRes]    = useState(20);
  const [minScale,   setMinScale]   = useState(5);   // ÷10
  const [maxScale,   setMaxScale]   = useState(10);  // ÷10
  const [rotation,   setRotation]   = useState(0);
  const [bgColor,    setBgColor]    = useState("#F4F1EA");
  const [invertLuma, setInvertLuma] = useState(false);
  const [gridOn,     setGridOn]     = useState(false);
  const [zoom,       setZoom]       = useState(1);
  const [svgSlots,   setSvgSlots]   = useState(Array(7).fill(null));

  const loadFile = useCallback(file => {
    if (!file || !file.type.startsWith("image/")) return;
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => { srcImgRef.current = img; setHasImage(true); setIsDithered(false); };
    img.src = url;
  }, []);

  const handleDrop = useCallback(e => {
    e.preventDefault(); setIsDragging(false);
    if (e.dataTransfer.files[0]) loadFile(e.dataTransfer.files[0]);
  }, [loadFile]);

  useEffect(() => {
    const onPaste = e => {
      const item = [...e.clipboardData.items].find(i => i.type.startsWith("image/"));
      if (item) loadFile(item.getAsFile());
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [loadFile]);

  const runDither = useCallback(() => {
    const src = srcImgRef.current;
    if (!src) return;

    const srcW = 1024;
    const srcH = fmt === "square" ? srcW : Math.round(srcW * src.naturalHeight / src.naturalWidth);
    const off = Object.assign(document.createElement("canvas"), { width: srcW, height: srcH });
    const octx = off.getContext("2d");
    octx.drawImage(src, 0, 0, srcW, srcH);
    const d = octx.getImageData(0, 0, srcW, srcH).data;

    const cols = Math.ceil(srcW / gridRes);
    const rows = Math.ceil(srcH / gridRes);
    const canvas = canvasRef.current;
    canvas.width  = cols * gridRes;
    canvas.height = rows * gridRes;
    const ctx = canvas.getContext("2d");

    const minSc = minScale / 10, maxSc = maxScale / 10;

    const bgR = parseInt(bgColor.slice(1,3),16);
    const bgG = parseInt(bgColor.slice(3,5),16);
    const bgB = parseInt(bgColor.slice(5,7),16);
    const ink = `rgb(${255-bgR},${255-bgG},${255-bgB})`;

    ctx.fillStyle = bgColor;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        const px  = Math.min(col*gridRes+(gridRes>>1), srcW-1);
        const py  = Math.min(row*gridRes+(gridRes>>1), srcH-1);
        const idx = (py*srcW+px)*4;
        let gray  = toGray(d[idx], d[idx+1], d[idx+2]);
        if (invertLuma) gray = 255 - gray;

        const bVal = BAYER8[row%8][col%8] / 64 * 255;
        if (gray > bVal) continue;

        const t = 1 - gray / 255;
        const sc = minSc + (maxSc - minSc) * t;
        const r  = (gridRes / 2) * Math.min(sc, 1.0) * 0.9;
        const cx = col * gridRes + gridRes / 2;
        const cy = row * gridRes + gridRes / 2;

        ctx.save();
        ctx.translate(cx, cy);
        if (rotation) ctx.rotate((rotation * Math.PI) / 180);
        ctx.fillStyle = ink;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    if (gridOn) {
      ctx.strokeStyle = "rgba(0,0,0,0.15)";
      ctx.lineWidth = 0.5;
      for (let c = 0; c <= cols; c++) {
        ctx.beginPath(); ctx.moveTo(c*gridRes,0); ctx.lineTo(c*gridRes,canvas.height); ctx.stroke();
      }
      for (let r = 0; r <= rows; r++) {
        ctx.beginPath(); ctx.moveTo(0,r*gridRes); ctx.lineTo(canvas.width,r*gridRes); ctx.stroke();
      }
    }
    setIsDithered(true);
  }, [fmt, gridRes, minScale, maxScale, rotation, bgColor, invertLuma, gridOn]);

  const handleProcess = () => {
    if (!hasImage) return;
    setProcessing(true);
    setTimeout(() => { runDither(); setProcessing(false); }, 40);
  };

  const handleExport = () => {
    if (!isDithered || !canvasRef.current) return;
    const a = document.createElement("a");
    a.download = "dither-output.svg";
    // Build SVG from current canvas state
    const canvas = canvasRef.current;
    const src = srcImgRef.current;
    const srcW = 1024;
    const srcH = fmt === "square" ? srcW : Math.round(srcW * src.naturalHeight / src.naturalWidth);
    const off = Object.assign(document.createElement("canvas"), { width: srcW, height: srcH });
    off.getContext("2d").drawImage(src, 0, 0, srcW, srcH);
    const d = off.getContext("2d").getImageData(0, 0, srcW, srcH).data;
    const cols = Math.ceil(srcW / gridRes), rows = Math.ceil(srcH / gridRes);
    const W = cols*gridRes, H = rows*gridRes;
    const minSc = minScale/10, maxSc = maxScale/10;
    const bgR=parseInt(bgColor.slice(1,3),16),bgG=parseInt(bgColor.slice(3,5),16),bgB=parseInt(bgColor.slice(5,7),16);
    const ink=`rgb(${255-bgR},${255-bgG},${255-bgB})`;
    const shapes = [];
    for (let row=0;row<rows;row++) for (let col=0;col<cols;col++) {
      const px=Math.min(col*gridRes+(gridRes>>1),srcW-1), py=Math.min(row*gridRes+(gridRes>>1),srcH-1);
      const idx=(py*srcW+px)*4;
      let gray=toGray(d[idx],d[idx+1],d[idx+2]);
      if (invertLuma) gray=255-gray;
      if (gray > BAYER8[row%8][col%8]/64*255) continue;
      const t=1-gray/255, sc=minSc+(maxSc-minSc)*t;
      const r=(gridRes/2)*Math.min(sc,1.0)*0.9;
      const cx=(col*gridRes+gridRes/2).toFixed(1), cy=(row*gridRes+gridRes/2).toFixed(1);
      shapes.push(`<circle cx="${cx}" cy="${cy}" r="${r.toFixed(2)}" fill="${ink}"/>`);
    }
    const svg=`<?xml version="1.0" encoding="UTF-8"?><svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><rect width="100%" height="100%" fill="${bgColor}"/>${shapes.join("")}</svg>`;
    a.href = URL.createObjectURL(new Blob([svg], {type:"image/svg+xml"}));
    a.click();
  };

  const handleBulk = e => {
    const files = [...e.target.files].slice(0, 7);
    const updated = [...svgSlots];
    files.forEach((file, i) => {
      const reader = new FileReader();
      reader.onload = ev => { updated[i] = ev.target.result; setSvgSlots([...updated]); };
      reader.readAsText(file);
    });
  };

  /* ── render ─────────────────────────────────────────────────────────────── */
  return (
    <div style={{ fontFamily:"'Archivo',sans-serif", background:C.bg, color:C.black, height:"100vh", display:"grid", gridTemplateRows:"74px 1fr", overflow:"hidden" }}>

      {/* ── HEADER ── */}
      <header style={{ display:"flex", alignItems:"center", justifyContent:"space-between", padding:"0 36px", borderBottom:B2, background:C.bg }}>
        <div style={{ display:"flex", alignItems:"center" }}>
          {/* CCNC logo — rounded-C + N letterforms */}
          <svg width="152" height="44" viewBox="0 0 152 44" fill="none" style={{ flexShrink:0 }}>
            <defs>
              <mask id="jm1">
                <rect x="0"   y="0" width="34" height="44" rx="9" fill="white"/>
                <rect x="15"  y="14" width="30" height="16" fill="black"/>
              </mask>
              <mask id="jm2">
                <rect x="38"  y="0" width="34" height="44" rx="9" fill="white"/>
                <rect x="53"  y="14" width="30" height="16" fill="black"/>
              </mask>
              <mask id="jm3">
                <rect x="114" y="0" width="38" height="44" rx="9" fill="white"/>
                <rect x="130" y="14" width="30" height="16" fill="black"/>
              </mask>
            </defs>
            <rect x="0"   y="0" width="34" height="44" fill="#000" mask="url(#jm1)"/>
            <rect x="38"  y="0" width="34" height="44" fill="#000" mask="url(#jm2)"/>
            <rect x="76"  y="0" width="10" height="44" rx="4" fill="#000"/>
            <polygon points="76,0 86,0 110,44 100,44" fill="#000"/>
            <rect x="100" y="0" width="10" height="44" rx="4" fill="#000"/>
            <rect x="114" y="0" width="38" height="44" fill="#000" mask="url(#jm3)"/>
          </svg>

          <div style={{ width:2, height:52, background:C.black, margin:"0 28px", flexShrink:0 }}/>

          <div style={{ display:"flex", alignItems:"baseline", gap:18 }}>
            <h1 style={{ fontSize:46, fontWeight:900, letterSpacing:"-0.02em", textTransform:"uppercase", lineHeight:1, margin:0 }}>
              Dither Tool
            </h1>
            <p style={{ fontSize:11, fontWeight:600, letterSpacing:"0.14em", textTransform:"uppercase", lineHeight:1.45 }}>
              RASTERIZE IMAGES<br/>INTO VECTOR DITHER
            </p>
          </div>
        </div>

        <div style={{ display:"flex", alignItems:"center", gap:32 }}>
          {["PROJECTS","PRESETS","ABOUT","HELP"].map(n => (
            <a key={n} href="#" style={{ fontSize:12, fontWeight:700, letterSpacing:"0.1em", textTransform:"uppercase", color:C.black, textDecoration:"none" }}>{n}</a>
          ))}
          <button onClick={handleExport} style={{ fontFamily:"'Archivo',sans-serif", fontSize:13, fontWeight:800, letterSpacing:"0.1em", textTransform:"uppercase", background:C.black, color:C.white, border:"none", padding:"0 24px", height:46, cursor:"pointer", display:"flex", alignItems:"center", gap:10 }}>
            EXPORT
            <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
              <path d="M2 12L12 2M12 2H6M12 2V8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
          </button>
        </div>
      </header>

      {/* ── MAIN ── */}
      <main style={{ display:"grid", gridTemplateColumns:"432px 1fr", overflow:"hidden" }}>

        {/* ── SIDEBAR ── */}
        <aside style={{ borderRight:B2, display:"grid", gridTemplateColumns:"30px 1fr", overflow:"hidden" }}>
          {/* Strip */}
          <div style={{ borderRight:B2, display:"flex", flexDirection:"column", justifyContent:"space-between", alignItems:"center", padding:"20px 0" }}>
            <span style={{ writingMode:"vertical-lr", transform:"rotate(180deg)", fontSize:9, fontWeight:700, letterSpacing:"0.22em", textTransform:"uppercase", whiteSpace:"nowrap" }}>
              Context, Concept &amp; Content
            </span>
            <span style={{ writingMode:"vertical-lr", fontSize:9, fontWeight:500, letterSpacing:"0.1em", color:C.muted, whiteSpace:"nowrap" }}>
              © CCNC Design 2024
            </span>
          </div>

          {/* Content */}
          <div style={{ display:"flex", flexDirection:"column", overflowY:"auto" }}>

            {/* 01 Canvas Format */}
            <div style={{ borderBottom:B2, padding:"18px 22px" }}>
              <SectionHead num="01" title="Canvas Format" />
              <TglGroup
                options={[{val:"original",label:"ORIGINAL RATIO"},{val:"square",label:"STRICT 1:1"}]}
                value={fmt} onChange={setFmt}
              />
            </div>

            {/* 02 Structure & Scale */}
            <div style={{ borderBottom:B2, padding:"18px 22px" }}>
              <SectionHead num="02" title="Structure &amp; Scale" />

              <RangeCtrl label="Grid Resolution" value={gridRes} display={`${gridRes} PX`} min={5} max={100} step={1} onChange={setGridRes} />
              <MinMaxLabels left="5" right="100" />

              <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:16, marginTop:14 }}>
                <div>
                  <RangeCtrl label="Min Scale" value={minScale} display={`${(minScale/10).toFixed(2)}x`} min={1} max={10} step={1} onChange={setMinScale} />
                  <MinMaxLabels left="0.1" right="1" />
                </div>
                <div>
                  <RangeCtrl label="Max Scale" value={maxScale} display={`${(maxScale/10).toFixed(2)}x`} min={5} max={20} step={1} onChange={setMaxScale} />
                  <MinMaxLabels left="0.5" right="2" />
                </div>
              </div>

              <div style={{ marginTop:14 }}>
                <RangeCtrl label="Rotation (90° snaps)" value={rotation} display={`${rotation}°`} min={0} max={270} step={90} onChange={setRotation} />
                <FourLabels labels={["0°","90°","180°","270°"]} />
              </div>
            </div>

            {/* 03 Tone Mapping */}
            <div style={{ borderBottom:B2, padding:"18px 22px" }}>
              <SectionHead num="03" title="Tone Mapping" />
              <div style={{ display:"flex", alignItems:"center", gap:10 }}>
                <span style={labelSt}>Background</span>
                <div onClick={() => document.getElementById("bg-picker").click()}
                  style={{ width:20, height:20, border:B2, background:bgColor, cursor:"pointer", flexShrink:0 }}/>
                <input id="bg-picker" type="color" value={bgColor} onChange={e => setBgColor(e.target.value)} style={{ display:"none" }}/>
                <span style={{ fontSize:12, fontWeight:600, letterSpacing:"0.04em" }}>{bgColor.toUpperCase()}</span>
                <button
                  onClick={() => setInvertLuma(v => !v)}
                  style={{ fontFamily:"'Archivo',sans-serif", fontSize:11, fontWeight:800, letterSpacing:"0.1em", textTransform:"uppercase", background: invertLuma ? C.white : C.black, color: invertLuma ? C.black : C.white, border: invertLuma ? B2 : "none", padding:"8px 14px", cursor:"pointer", marginLeft:"auto", flexShrink:0 }}
                >
                  {invertLuma ? "NORMAL LUMA" : "INVERT LUMA"}
                </button>
              </div>
            </div>

            {/* 04 Shape Sequence */}
            <div style={{ borderBottom:B2, padding:"18px 22px" }}>
              <SectionHead num="04" title="Shape Sequence" />
              <p style={{ fontSize:11, fontWeight:500, letterSpacing:"0.03em", lineHeight:1.55, marginBottom:14, color:"#444" }}>
                Upload 7 SVGs mapping from pure shadow to pure highlight.
                They will be used to build the tonal ramp.
              </p>
              <button
                onClick={() => bulkRef.current?.click()}
                style={{ fontFamily:"'Archivo',sans-serif", fontSize:11, fontWeight:800, letterSpacing:"0.1em", textTransform:"uppercase", background:C.bg, color:C.black, border:B2, padding:"13px 0", width:"100%", cursor:"pointer", display:"flex", alignItems:"center", justifyContent:"center", gap:10 }}
              >
                <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
                  <path d="M7 11V3M3 7l4-4 4 4M1 12h12" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                </svg>
                BULK UPLOAD SVGs
              </button>
              <input ref={bulkRef} type="file" accept=".svg" multiple style={{ display:"none" }} onChange={handleBulk}/>
            </div>

            {/* Process */}
            <div style={{ padding:"18px 22px", marginTop:"auto", borderTop:B1 }}>
              <button
                onClick={handleProcess}
                disabled={!hasImage || processing}
                style={{ fontFamily:"'Archivo',sans-serif", fontSize:20, fontWeight:900, letterSpacing:"0.1em", textTransform:"uppercase", background: !hasImage ? "#333" : C.black, color:C.white, border:"none", padding:"18px 24px", width:"100%", cursor: hasImage ? "pointer" : "not-allowed", display:"flex", alignItems:"center", justifyContent:"space-between", marginBottom:10, opacity: hasImage ? 1 : 0.5 }}
              >
                <span>{processing ? "PROCESSING…" : "PROCESS DITHER"}</span>
                <svg width="22" height="22" viewBox="0 0 22 22" fill="none">
                  <path d="M4 11h14M12 5l6 6-6 6" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/>
                </svg>
              </button>
              <p style={{ fontSize:10, fontWeight:700, letterSpacing:"0.18em", textTransform:"uppercase", textAlign:"center", color:C.muted }}>
                GENERATE VECTOR DITHER OUTPUT
              </p>
            </div>
          </div>
        </aside>

        {/* ── PREVIEW PANE ── */}
        <div style={{ display:"flex", flexDirection:"column", overflow:"hidden" }}
          onDragOver={e => { e.preventDefault(); setIsDragging(true); }}
          onDragLeave={e => { if (!e.currentTarget.contains(e.relatedTarget)) setIsDragging(false); }}
          onDrop={handleDrop}
        >
          {/* Toolbar */}
          <div style={{ display:"flex", alignItems:"center", padding:"0 24px", height:48, borderBottom:B2, flexShrink:0, gap:20 }}>
            <span style={{ fontSize:11, fontWeight:800, letterSpacing:"0.16em", textTransform:"uppercase" }}>PREVIEW</span>
            <div style={{ flex:1 }}/>
            <span style={labelSt}>GRID</span>
            <TglSmall value={gridOn} onTrue={() => setGridOn(true)} onFalse={() => setGridOn(false)} />
            <div style={{ width:1, height:22, background:"#ccc", margin:"0 4px" }}/>
            <span style={labelSt}>ZOOM</span>
            <select
              value={zoom}
              onChange={e => setZoom(parseFloat(e.target.value))}
              style={{ fontFamily:"'Archivo',sans-serif", fontSize:11, fontWeight:700, letterSpacing:"0.06em", background:C.bg, border:B2, padding:"4px 8px", cursor:"pointer" }}
            >
              {[0.5,1,1.5,2,3].map(z => <option key={z} value={z}>{z*100}%</option>)}
            </select>
            <button style={{ background:"none", border:"none", cursor:"pointer", padding:2, display:"flex", alignItems:"center" }}>
              <svg width="18" height="18" viewBox="0 0 18 18" fill="none">
                <path d="M2 6V2h4M12 2h4v4M16 12v4h-4M6 16H2v-4" stroke="#000" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
            </button>
          </div>

          {/* Canvas */}
          <div
            style={{ flex:1, position:"relative", overflow:"hidden", display:"flex", alignItems:"center", justifyContent:"center", background:C.bg, cursor: hasImage && !isDithered ? "default" : "default" }}
            onClick={!hasImage ? () => fileRef.current?.click() : undefined}
          >
            {isDragging && (
              <div style={{ position:"absolute", inset:0, border:`3px dashed ${C.black}`, background:"rgba(244,241,234,.85)", display:"flex", alignItems:"center", justifyContent:"center", zIndex:20 }}>
                <span style={{ fontSize:18, fontWeight:900, letterSpacing:"0.1em", textTransform:"uppercase" }}>DROP TO LOAD</span>
              </div>
            )}

            {/* Corner marks */}
            {[["tl","top:10px;left:12px"],["tr","top:10px;right:12px"],["bl","bottom:10px;left:12px"],["br","bottom:10px;right:12px"]].map(([k,pos]) => (
              <span key={k} style={{ position:"absolute", fontSize:24, fontWeight:300, lineHeight:1, color:"#aaa", userSelect:"none", pointerEvents:"none", ...Object.fromEntries(pos.split(";").map(p=>p.split(":")).map(([k,v])=>[k.trim(),v.trim()])) }}>+</span>
            ))}

            {!hasImage && (
              <div style={{ display:"flex", flexDirection:"column", alignItems:"center", gap:10, textAlign:"center", cursor:"pointer" }}
                onClick={() => fileRef.current?.click()}>
                <div style={{ position:"relative", marginBottom:6 }}>
                  <svg width="88" height="74" viewBox="0 0 88 74" fill="none">
                    <rect x="1" y="1" width="86" height="72" rx="4" stroke="#000" strokeWidth="2"/>
                    <circle cx="27" cy="23" r="10" stroke="#000" strokeWidth="2"/>
                    <path d="M1 56l22-20 20 18 16-14 28 16" stroke="#000" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                  </svg>
                  <div style={{ position:"absolute", bottom:-8, right:-10, width:28, height:28, background:C.black, borderRadius:"50%", display:"flex", alignItems:"center", justifyContent:"center", color:C.white, fontSize:20, fontWeight:300, lineHeight:1 }}>+</div>
                </div>
                <p style={{ fontSize:26, fontWeight:900, letterSpacing:"0.06em", textTransform:"uppercase" }}>NO IMAGE LOADED</p>
                <p style={{ fontSize:13, fontWeight:500, letterSpacing:"0.04em", color:"#555", lineHeight:1.6 }}>
                  Drop an image here or click to browse.<br/>PNG, JPG, WEBP up to 20MB
                </p>
              </div>
            )}

            {hasImage && !isDithered && srcImgRef.current && (
              <img src={srcImgRef.current.src} alt="source"
                style={{ maxWidth:"90%", maxHeight:"90%", objectFit:"contain", boxShadow:"0 4px 32px rgba(0,0,0,.12)" }}/>
            )}

            <canvas
              ref={canvasRef}
              style={{ display: isDithered ? "block" : "none", maxWidth:"90%", maxHeight:"90%", boxShadow:"0 4px 32px rgba(0,0,0,.12)", transform:`scale(${zoom})` }}
            />

            <input ref={fileRef} type="file" accept="image/*" style={{ display:"none" }} onChange={e => loadFile(e.target.files[0])}/>
          </div>

          {/* Shape Sequence */}
          <div style={{ borderTop:B2, flexShrink:0 }}>
            <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", padding:"10px 24px", borderBottom:B1 }}>
              <span style={{ fontSize:11, fontWeight:800, letterSpacing:"0.12em", textTransform:"uppercase" }}>SHAPE SEQUENCE (7 STEPS)</span>
              <button
                onClick={() => setSvgSlots(Array(7).fill(null))}
                style={{ fontFamily:"'Archivo',sans-serif", fontSize:10, fontWeight:700, letterSpacing:"0.1em", textTransform:"uppercase", background:"none", border:"none", cursor:"pointer", display:"flex", alignItems:"center", gap:6 }}
              >
                CLEAR ALL &nbsp;✕
              </button>
            </div>

            <div style={{ display:"grid", gridTemplateColumns:"repeat(7,1fr)" }}>
              {TONAL_NAMES.map((name, i) => (
                <SlotCard key={i} idx={i} name={name} hasFile={!!svgSlots[i]}
                  onUpload={file => {
                    const reader = new FileReader();
                    reader.onload = ev => { const updated=[...svgSlots]; updated[i]=ev.target.result; setSvgSlots(updated); };
                    reader.readAsText(file);
                  }}
                />
              ))}
            </div>

            <div style={{ display:"flex", alignItems:"center", gap:14, padding:"8px 24px", borderTop:B1 }}>
              <span style={{ fontSize:9, fontWeight:700, letterSpacing:"0.14em", textTransform:"uppercase", whiteSpace:"nowrap", flexShrink:0 }}>PURE SHADOW</span>
              <div style={{ flex:1, height:1, background:C.black }}/>
              <span style={{ fontSize:9, fontWeight:700, letterSpacing:"0.14em", textTransform:"uppercase", whiteSpace:"nowrap", flexShrink:0 }}>PURE HIGHLIGHT</span>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}

/* ── SlotCard ────────────────────────────────────────────────────────────────── */
function SlotCard({ idx, name, hasFile, onUpload }) {
  const ref = useRef(null);
  return (
    <div style={{ borderRight: idx < 6 ? B1 : "none", display:"flex", flexDirection:"column", alignItems:"center", padding:"10px 8px 0", gap:4 }}>
      <div style={{ fontSize:10, fontWeight:800, letterSpacing:"0.1em", textTransform:"uppercase", textAlign:"center", whiteSpace:"nowrap" }}>{name}</div>
      <div style={{ fontSize:9, fontWeight:500, color:"#888", marginTop:-2 }}>({idx})</div>
      <div
        onClick={() => ref.current?.click()}
        style={{ width:"100%", aspectRatio:"1", border:B2, background: hasFile ? "#EDEAE1" : C.white, display:"flex", flexDirection:"column", alignItems:"center", justifyContent:"center", gap:4, cursor:"pointer", marginTop:4, transition:"background .15s" }}
      >
        {hasFile ? (
          <>
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
              <path d="M2 12l4-4 3 3 5-6" stroke="#000" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
            <span style={{ fontSize:8, fontWeight:700, letterSpacing:"0.1em", textTransform:"uppercase", color:"#000", textAlign:"center", lineHeight:1.4 }}>LOADED</span>
          </>
        ) : (
          <>
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
              <path d="M8 12V4M4 8l4-4 4 4M1 14h14" stroke="#555" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
            <span style={{ fontSize:8, fontWeight:700, letterSpacing:"0.1em", textTransform:"uppercase", color:"#555", textAlign:"center", lineHeight:1.4 }}>UPLOAD<br/>SVG</span>
          </>
        )}
      </div>
      <div style={{ background:C.black, color:C.white, fontSize:11, fontWeight:700, letterSpacing:"0.06em", width:"100%", textAlign:"center", padding:"5px 0", marginTop:4 }}>{idx}</div>
      <input ref={ref} type="file" accept=".svg" style={{ display:"none" }} onChange={e => { if(e.target.files[0]) onUpload(e.target.files[0]); }}/>
    </div>
  );
}

/* ── TglSmall ────────────────────────────────────────────────────────────────── */
function TglSmall({ value, onTrue, onFalse }) {
  const base = { fontFamily:"'Archivo',sans-serif", fontSize:10, fontWeight:800, letterSpacing:"0.1em", textTransform:"uppercase", padding:"5px 10px", border:B2, cursor:"pointer" };
  return (
    <div style={{ display:"flex" }}>
      <button onClick={onTrue}  style={{ ...base, background: value ? C.black : C.bg, color: value ? C.white : C.black }}>ON</button>
      <button onClick={onFalse} style={{ ...base, background: !value ? C.black : C.bg, color: !value ? C.white : C.black, marginLeft:-2 }}>OFF</button>
    </div>
  );
}

/* ── shared micro styles ─────────────────────────────────────────────────────── */
const labelSt = { fontSize:10, fontWeight:700, letterSpacing:"0.12em", textTransform:"uppercase" };
const mmSt    = { fontSize:9, fontWeight:600, letterSpacing:"0.06em", color:"#888" };
const rangeSt = { WebkitAppearance:"none", width:"100%", height:2, background:C.black, outline:"none", cursor:"pointer", borderRadius:0, display:"block" };
