import React, { useCallback, useRef, useState } from "react";

/* ─── tokens ─────────────────────────────────────────────────────────── */
const C = {
  bg:         "#0D0D0D",
  surface:    "#161616",
  surface2:   "#1E1E1E",
  border:     "#2A2A2A",
  border2:    "#383838",
  text:       "#F0EDE8",
  muted:      "#6B6B6B",
  orange:     "#FF5500",
  orangeDim:  "rgba(255,85,0,0.12)",
  green:      "#4ADE80",
  greenDim:   "rgba(74,222,128,0.1)",
};

const R = { card: 12, sm: 8 };

/* ─── primitives ──────────────────────────────────────────────────────── */
function ChevronIcon({ open }) {
  return (
    <svg
      width="16" height="16" viewBox="0 0 16 16" fill="none"
      style={{ transition: "transform .2s", transform: open ? "rotate(180deg)" : "none", flexShrink: 0 }}
    >
      <path d="M4 6l4 4 4-4" stroke={C.muted} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function RangeControl({ label, id, min, max, step, value, format, onChange }) {
  const display = format ? format(value) : String(value);
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <span style={{ fontSize: 11, fontWeight: 600, letterSpacing: "0.08em", textTransform: "uppercase", color: C.muted }}>
          {label}
        </span>
        <span style={{ fontSize: 12, fontWeight: 600, color: C.orange }}>{display}</span>
      </div>
      <input
        type="range" id={id} min={min} max={max} step={step} value={value}
        onChange={e => onChange(step % 1 !== 0 ? parseFloat(e.target.value) : parseInt(e.target.value, 10))}
        style={rangeStyle}
      />
    </div>
  );
}

const rangeStyle = {
  WebkitAppearance: "none", width: "100%", height: 4,
  background: "#2A2A2A", borderRadius: 2, outline: "none", cursor: "pointer",
};

function SelectOpts({ options, value, onChange }) {
  return (
    <div style={{ display: "grid", gridTemplateColumns: `repeat(${Math.min(options.length, 4)}, 1fr)`, gap: 8 }}>
      {options.map(opt => (
        <button
          key={opt}
          onClick={() => onChange(opt)}
          style={{
            fontFamily: "'Archivo', sans-serif",
            fontSize: 12, fontWeight: 600, letterSpacing: "0.06em", textTransform: "uppercase",
            padding: "8px 0", border: "1px solid",
            borderRadius: R.sm, cursor: "pointer", transition: "all .15s",
            background:    value === opt ? C.orangeDim : C.surface2,
            borderColor:   value === opt ? C.orange    : C.border2,
            color:         value === opt ? C.orange    : C.muted,
          }}
        >
          {opt}
        </button>
      ))}
    </div>
  );
}

function ColorSwatches({ swatches, value, onChange }) {
  return (
    <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
      {swatches.map(hex => (
        <div
          key={hex}
          onClick={() => onChange(hex)}
          style={{
            width: 28, height: 28, borderRadius: 6, background: hex, cursor: "pointer",
            border: `2px solid ${value === hex ? C.orange : "transparent"}`,
            transition: "border-color .15s, transform .1s",
          }}
        />
      ))}
    </div>
  );
}

function SectionCard({ num, title, children }) {
  const [open, setOpen] = useState(num === "01");
  return (
    <div style={{
      border: `1px solid ${C.border}`, borderRadius: R.card,
      overflow: "hidden", background: C.surface,
    }}>
      <div
        role="button" tabIndex={0}
        onClick={() => setOpen(o => !o)}
        onKeyDown={e => e.key === "Enter" && setOpen(o => !o)}
        style={{
          display: "flex", alignItems: "center", justifyContent: "space-between",
          padding: "14px 16px", cursor: "pointer", userSelect: "none",
          background: open ? C.surface2 : C.surface, transition: "background .15s",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
          <span style={{
            fontSize: 11, fontWeight: 800, letterSpacing: "0.12em",
            color: C.orange, background: C.orangeDim,
            border: `1px solid ${C.orange}`, width: 26, height: 26, borderRadius: 6,
            display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0,
          }}>
            {num}
          </span>
          <span style={{
            fontSize: 13, fontWeight: 700, letterSpacing: "0.06em",
            textTransform: "uppercase", color: C.text,
          }}>
            {title}
          </span>
        </div>
        <ChevronIcon open={open} />
      </div>
      {open && (
        <div style={{
          borderTop: `1px solid ${C.border}`, padding: 16,
          display: "flex", flexDirection: "column", gap: 14,
        }}>
          {children}
        </div>
      )}
    </div>
  );
}

/* ─── dithering logic ─────────────────────────────────────────────────── */
const BAYER4 = [[0,8,2,10],[12,4,14,6],[3,11,1,9],[15,7,13,5]];

function hexToRgb(hex) {
  return [parseInt(hex.slice(1,3),16), parseInt(hex.slice(3,5),16), parseInt(hex.slice(5,7),16)];
}

function getGray(r,g,b,contrast) {
  let gray = 0.299*r + 0.587*g + 0.114*b;
  if (contrast) { const f = (259*(contrast+255))/(255*(259-contrast)); gray = f*(gray-128)+128; }
  return Math.max(0, Math.min(255, gray));
}

function drawShape(ctx, shape, cx, cy, r, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  if (shape === "Circle")        { ctx.arc(cx, cy, r, 0, Math.PI*2); }
  else if (shape === "Square")   { ctx.rect(cx-r, cy-r, r*2, r*2); }
  else if (shape === "Diamond")  { ctx.moveTo(cx,cy-r); ctx.lineTo(cx+r,cy); ctx.lineTo(cx,cy+r); ctx.lineTo(cx-r,cy); ctx.closePath(); }
  else if (shape === "Cross")    { const t=r*0.35; ctx.rect(cx-t,cy-r,t*2,r*2); ctx.rect(cx-r,cy-t,r*2,t*2); }
  ctx.fill();
}

/* ─── main component ──────────────────────────────────────────────────── */
export default function DitherTool() {
  const fileInputRef    = useRef(null);
  const canvasRef       = useRef(null);
  const sourceImgRef    = useRef(null);
  const [hasImage,  setHasImage]  = useState(false);
  const [isDone,    setIsDone]    = useState(false);
  const [isDragging,setIsDragging]= useState(false);
  const [processing,setProcessing]= useState(false);
  const [status,    setStatus]    = useState("No Image");

  /* settings */
  const [size,       setSize]       = useState(1024);
  const [gridSize,   setGridSize]   = useState(8);
  const [scale,      setScale]      = useState(1.0);
  const [threshold,  setThreshold]  = useState(128);
  const [contrast,   setContrast]   = useState(0);
  const [ditherMode, setDitherMode] = useState("Ordered");
  const [shape,      setShape]      = useState("Circle");
  const [color,      setColor]      = useState("#F0EDE8");
  const [format,     setFormat]     = useState("SVG");

  const loadFile = useCallback(file => {
    if (!file || !file.type.startsWith("image/")) return;
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      sourceImgRef.current = img;
      setHasImage(true);
      setIsDone(false);
      setStatus(`${img.naturalWidth} × ${img.naturalHeight}`);
    };
    img.src = url;
  }, []);

  const handleDrop = useCallback(e => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files[0]) loadFile(e.dataTransfer.files[0]);
  }, [loadFile]);

  const applyDither = useCallback(() => {
    const src = sourceImgRef.current;
    if (!src) return;
    const offscreen = document.createElement("canvas");
    offscreen.width  = size;
    offscreen.height = Math.round(size * src.naturalHeight / src.naturalWidth);
    const octx = offscreen.getContext("2d");
    octx.drawImage(src, 0, 0, offscreen.width, offscreen.height);
    const imgData = octx.getImageData(0, 0, offscreen.width, offscreen.height);
    const d = imgData.data;
    const sw = offscreen.width, sh = offscreen.height;

    const cols = Math.ceil(sw / gridSize);
    const rows = Math.ceil(sh / gridSize);
    const cell = gridSize * scale;
    const canvas = canvasRef.current;
    canvas.width  = cols * cell;
    canvas.height = rows * cell;
    const ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    const errors = new Float32Array(sw * sh);

    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        const px  = Math.min(col*gridSize + (gridSize>>1), sw-1);
        const py  = Math.min(row*gridSize + (gridSize>>1), sh-1);
        const idx = (py*sw + px)*4;
        let gray  = getGray(d[idx], d[idx+1], d[idx+2], contrast);
        let on = false;

        if (ditherMode === "Ordered") {
          on = gray < BAYER4[row%4][col%4]/16*255 + threshold - 128;
        } else {
          gray = Math.max(0, Math.min(255, gray + errors[py*sw+px]));
          on   = gray < threshold;
          const err = gray - (on ? 0 : 255);
          if (px+1 < sw)              errors[py*sw+(px+1)]       += err*7/16;
          if (px-1 >= 0 && py+1 < sh) errors[(py+1)*sw+(px-1)]   += err*3/16;
          if (py+1 < sh)              errors[(py+1)*sw+px]        += err*5/16;
          if (px+1 < sw && py+1 < sh) errors[(py+1)*sw+(px+1)]   += err*1/16;
        }
        if (on) drawShape(ctx, shape, col*cell+cell/2, row*cell+cell/2, (cell/2)*0.85, color);
      }
    }
    setIsDone(true);
    setStatus(`${canvas.width} × ${canvas.height} — dithered`);
  }, [size, gridSize, scale, threshold, contrast, ditherMode, shape, color]);

  const handleProcess = () => {
    if (!sourceImgRef.current) return;
    setProcessing(true);
    setTimeout(() => { applyDither(); setProcessing(false); }, 60);
  };

  const handleExport = () => {
    if (!canvasRef.current || !isDone) return;
    const link = document.createElement("a");
    link.download = `dither-output.${format.toLowerCase()}`;
    link.href = canvasRef.current.toDataURL("image/png");
    link.click();
  };

  const handleReset = () => {
    sourceImgRef.current = null;
    setHasImage(false);
    setIsDone(false);
    setStatus("No Image");
    if (canvasRef.current) {
      canvasRef.current.getContext("2d").clearRect(0,0,canvasRef.current.width,canvasRef.current.height);
    }
  };

  /* ── render ─────────────────────────────────────────────────────────── */
  return (
    <div style={{ fontFamily: "'Archivo', sans-serif", background: C.bg, color: C.text, height: "100vh", display: "grid", gridTemplateRows: "64px 1fr", overflow: "hidden" }}>

      {/* ── Header ─────────────────────────────────────────────────────── */}
      <header style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "0 28px", borderBottom: `1px solid ${C.border}`, background: C.bg }}>
        <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <div style={{ width: 32, height: 32, background: C.orange, borderRadius: 6, display: "flex", alignItems: "center", justifyContent: "center" }}>
              <svg width="18" height="18" viewBox="0 0 18 18" fill="none">
                <rect x="2" y="2" width="6" height="6" fill="white" />
                <rect x="10" y="2" width="6" height="6" fill="white" opacity=".5" />
                <rect x="2" y="10" width="6" height="6" fill="white" opacity=".5" />
                <rect x="10" y="10" width="6" height="6" fill="white" />
              </svg>
            </div>
            <span style={{ fontSize: 13, fontWeight: 700, letterSpacing: "0.12em", textTransform: "uppercase" }}>CCNC</span>
          </div>
          <div style={{ width: 1, height: 28, background: C.border2 }} />
          <span style={{ fontSize: 15, fontWeight: 600, letterSpacing: "0.04em" }}>Dither Tool</span>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <span style={{ fontSize: 11, fontWeight: 600, letterSpacing: "0.1em", textTransform: "uppercase", color: C.orange, background: C.orangeDim, border: `1px solid ${C.orange}`, padding: "4px 10px", borderRadius: 20 }}>Beta</span>
          <button onClick={handleReset} style={btnGhostStyle}>Reset</button>
          <button onClick={handleExport} style={btnPrimaryStyle}>
            <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
              <path d="M7 1v8M4 6l3 3 3-3M2 11h10" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            Export
          </button>
        </div>
      </header>

      {/* ── Main ───────────────────────────────────────────────────────── */}
      <main style={{ display: "grid", gridTemplateColumns: "360px 1fr", overflow: "hidden" }}>

        {/* Sidebar */}
        <aside style={{ borderRight: `1px solid ${C.border}`, overflowY: "auto", padding: "24px 20px", display: "flex", flexDirection: "column", gap: 6 }}>

          {/* Upload zone */}
          <div
            onClick={() => fileInputRef.current?.click()}
            onDragOver={e => { e.preventDefault(); }}
            onDrop={e => { e.preventDefault(); loadFile(e.dataTransfer.files[0]); }}
            style={{
              border: `1.5px dashed ${C.border2}`, borderRadius: R.card,
              padding: "20px", textAlign: "center", cursor: "pointer",
              marginBottom: 8, transition: "all .2s",
            }}
          >
            <div style={{ width: 40, height: 40, margin: "0 auto 10px", borderRadius: 10, background: C.surface2, display: "flex", alignItems: "center", justifyContent: "center", color: C.muted }}>
              <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
                <path d="M10 3v10M6 7l4-4 4 4M3 15h14" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </div>
            <p style={{ fontSize: 12, color: C.muted, lineHeight: 1.5 }}>
              <strong style={{ color: C.text, fontWeight: 600 }}>Drop image here</strong><br />or click to browse
            </p>
            <input ref={fileInputRef} type="file" accept="image/*" style={{ display: "none" }} onChange={e => loadFile(e.target.files[0])} />
          </div>

          {/* Sections */}
          <SectionCard num="01" title="Canvas Format">
            <RangeControl label="Output Size" min={256} max={4096} step={128} value={size} format={v => `${v} px`} onChange={setSize} />
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <span style={{ fontSize: 11, fontWeight: 600, letterSpacing: "0.08em", textTransform: "uppercase", color: C.muted }}>Format</span>
              <SelectOpts options={["SVG","PNG"]} value={format} onChange={setFormat} />
            </div>
          </SectionCard>

          <SectionCard num="02" title="Structure &amp; Scale">
            <RangeControl label="Grid Size" min={2} max={32} step={1} value={gridSize} onChange={setGridSize} />
            <RangeControl label="Scale" min={0.5} max={4} step={0.1} value={scale} format={v => `${v.toFixed(1)}×`} onChange={setScale} />
          </SectionCard>

          <SectionCard num="03" title="Tone Mapping">
            <RangeControl label="Threshold" min={0} max={255} step={1} value={threshold} onChange={setThreshold} />
            <RangeControl label="Contrast" min={-100} max={100} step={1} value={contrast} format={v => `${v > 0 ? "+" : ""}${v}`} onChange={setContrast} />
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <span style={{ fontSize: 11, fontWeight: 600, letterSpacing: "0.08em", textTransform: "uppercase", color: C.muted }}>Dither Mode</span>
              <SelectOpts options={["Ordered","Error Diff"]} value={ditherMode} onChange={setDitherMode} />
            </div>
          </SectionCard>

          <SectionCard num="04" title="Shape Sequence">
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <span style={{ fontSize: 11, fontWeight: 600, letterSpacing: "0.08em", textTransform: "uppercase", color: C.muted }}>Shape Type</span>
              <SelectOpts options={["Circle","Square","Diamond","Cross"]} value={shape} onChange={setShape} />
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <span style={{ fontSize: 11, fontWeight: 600, letterSpacing: "0.08em", textTransform: "uppercase", color: C.muted }}>Ink Colour</span>
              <ColorSwatches swatches={["#F0EDE8","#FF5500","#4ADE80","#60A5FA","#F59E0B","#E879F9"]} value={color} onChange={setColor} />
            </div>
          </SectionCard>

          {/* Process CTA */}
          <div style={{ marginTop: 8 }}>
            <button
              onClick={handleProcess}
              disabled={!hasImage || processing}
              style={{
                ...btnProcessStyle,
                opacity: !hasImage || processing ? 0.5 : 1,
                cursor:  !hasImage || processing ? "not-allowed" : "pointer",
              }}
            >
              {processing ? (
                <span style={{ fontSize: 13 }}>Processing…</span>
              ) : (
                <>
                  <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
                    <path d="M8 2v4l3-2" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                    <path d="M13.5 8A5.5 5.5 0 1 1 8 2.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                  </svg>
                  Process Dither
                </>
              )}
            </button>
          </div>
        </aside>

        {/* Preview */}
        <section
          style={{ position: "relative", overflow: "hidden", background: C.surface, display: "flex", flexDirection: "column" }}
          onDragOver={e => { e.preventDefault(); setIsDragging(true); }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
        >
          {/* Toolbar */}
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "12px 20px", borderBottom: `1px solid ${C.border}`, flexShrink: 0 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <span style={{ fontSize: 11, fontWeight: 700, letterSpacing: "0.12em", textTransform: "uppercase", color: C.muted }}>Preview</span>
              <span style={{
                fontSize: 11, fontWeight: 600, letterSpacing: "0.06em", borderRadius: 20, padding: "3px 10px", border: "1px solid",
                color:       isDone ? C.green  : C.muted,
                borderColor: isDone ? "#4ADE8044" : C.border,
                background:  isDone ? C.greenDim  : C.surface2,
              }}>
                {status}
              </span>
            </div>
          </div>

          {/* Canvas area */}
          <div style={{
            flex: 1, display: "flex", alignItems: "center", justifyContent: "center",
            position: "relative", overflow: "hidden",
            backgroundImage: "radial-gradient(circle, #2A2A2A 1px, transparent 1px)",
            backgroundSize: "28px 28px",
          }}>
            {/* Drop overlay */}
            {isDragging && (
              <div style={{ position: "absolute", inset: 0, border: `3px dashed ${C.orange}`, background: C.orangeDim, display: "flex", alignItems: "center", justifyContent: "center", zIndex: 20 }}>
                <span style={{ fontSize: 20, fontWeight: 800, letterSpacing: "0.06em", textTransform: "uppercase", color: C.orange }}>Drop to load</span>
              </div>
            )}

            {/* Placeholder */}
            {!hasImage && (
              <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 16, textAlign: "center" }}>
                <div style={{ width: 72, height: 72, borderRadius: 18, background: C.surface2, border: `1px solid ${C.border2}`, display: "flex", alignItems: "center", justifyContent: "center", color: C.muted }}>
                  <svg width="32" height="32" viewBox="0 0 32 32" fill="none">
                    <rect x="4" y="6" width="24" height="20" rx="3" stroke="currentColor" strokeWidth="1.5" />
                    <circle cx="11" cy="13" r="2.5" stroke="currentColor" strokeWidth="1.5" />
                    <path d="M4 22l7-6 5 5 4-4 8 5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </div>
                <h2 style={{ fontSize: 22, fontWeight: 800, letterSpacing: "-0.02em", color: C.text }}>Drag &amp; Drop</h2>
                <p style={{ fontSize: 13, color: C.muted, letterSpacing: "0.04em" }}>Drop an image here to begin dithering</p>
              </div>
            )}

            {/* Source preview (pre-process) */}
            {hasImage && !isDone && (
              <img
                src={sourceImgRef.current?.src}
                alt="source"
                style={{ maxWidth: "90%", maxHeight: "90%", objectFit: "contain", borderRadius: R.card, boxShadow: `0 0 0 1px ${C.border}, 0 32px 64px rgba(0,0,0,.6)` }}
              />
            )}

            {/* Dither canvas (post-process) */}
            <canvas
              ref={canvasRef}
              style={{ display: isDone ? "block" : "none", maxWidth: "90%", maxHeight: "90%", borderRadius: R.card, boxShadow: `0 0 0 1px ${C.border}, 0 32px 64px rgba(0,0,0,.6)` }}
            />
          </div>
        </section>

      </main>
    </div>
  );
}

/* ─── button styles ───────────────────────────────────────────────────── */
const baseBtn = {
  fontFamily: "'Archivo', sans-serif", fontSize: 13, fontWeight: 700,
  letterSpacing: "0.08em", textTransform: "uppercase", cursor: "pointer",
  border: "none", borderRadius: R.sm, transition: "opacity .15s",
};

const btnGhostStyle = {
  ...baseBtn, background: "#1E1E1E", color: "#6B6B6B", padding: "9px 18px",
};

const btnPrimaryStyle = {
  ...baseBtn, background: "#FF5500", color: "#fff", padding: "9px 22px",
  display: "flex", alignItems: "center", gap: 8,
};

const btnProcessStyle = {
  ...baseBtn, width: "100%", background: "#FF5500", color: "#fff",
  padding: 16, fontSize: 14, fontWeight: 800, borderRadius: R.card,
  display: "flex", alignItems: "center", justifyContent: "center", gap: 10,
};
