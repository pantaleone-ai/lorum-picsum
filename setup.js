const fs = require('fs');
const path = require('path');


const projectFiles = {
  'package.json': `{
  "name": "modern-ai-curator-nextjs",
  "version": "1.0.0",
  "private": true,
  "scripts": {
    "dev": "next dev",
    "build": "next build",
    "start": "next start",
    "lint": "next lint"
  },
  "dependencies": {
    "lucide-react": "^0.263.1",
    "next": "latest",
    "react": "^18.2.0",
    "react-dom": "^18.2.0"
  },
  "devDependencies": {
    "autoprefixer": "^10.4.14",
    "postcss": "^8.4.27",
    "tailwindcss": "^3.3.3"
  }
}`,
  'tailwind.config.js': `/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {},
  },
  plugins: [],
}`,
  'postcss.config.js': `module.exports = {
  plugins: {
    tailwindcss: {},
    autoprefixer: {},
  },
}`,
  '.gitignore': `node_modules
.next
out
build
.env*.local
.DS_Store`,
  'app/layout.jsx': `import './globals.css'


export const metadata = {
  title: 'Curator AI',
  description: 'A real-time AI image filtering gallery powered by Gemini',
}


export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  )
}`,
  'app/globals.css': `@tailwind base;
@tailwind components;
@tailwind utilities;


body {
  margin: 0;
  background-color: #0a0a0c;
  color: #e2e8f0;
}`,
  'app/page.jsx': `"use client";


import React, { useState, useEffect, useRef, useCallback } from 'react';
import { 
  Loader2, 
  ExternalLink, 
  Sparkles, 
  Zap, 
  Settings2, 
  Copy, 
  CheckCircle2,
  Trash2,
  Play,
  Maximize2
} from 'lucide-react';


const App = () => {
  const [images, setImages] = useState([]);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [copyStatus, setCopyStatus] = useState(null);
 
  const [filterCriteria, setFilterCriteria] = useState("minimalist design, modern architecture, sleek drinkware, or high-end product photography");
  const [chunkSize, setChunkSize] = useState(5);
  const [isPaused, setIsPaused] = useState(false);


  const observer = useRef();
  const apiKey = "";


  const copyToClipboard = (url, id) => {
    const el = document.createElement('textarea');
    el.value = url;
    document.body.appendChild(el);
    el.select();
    document.execCommand('copy');
    document.body.removeChild(el);
    
    setCopyStatus(id);
    setTimeout(() => setCopyStatus(null), 2000);
  };


  const handleExpand = (e, url) => {
    e.stopPropagation();
    window.open(url, '_blank');
  };


  const fetchWithRetry = async (url, options, retries = 5, backoff = 1000) => {
    try {
      const response = await fetch(url, options);
      if (!response.ok) throw new Error(\`HTTP error! status: \${response.status}\`);
      return await response.json();
    } catch (error) {
      if (retries > 0) {
        await new Promise(resolve => setTimeout(resolve, backoff));
        return fetchWithRetry(url, options, retries - 1, backoff * 2);
      }
      throw error;
    }
  };


  const analyzeImage = async (imageUrl) => {
    const prompt = \`Does this image contain \${filterCriteria}? Respond with only 'true' or 'false'.\`;
    
    try {
      const response = await fetch(imageUrl);
      const blob = await response.blob();
      const base64Data = await new Promise((resolve) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(reader.result.split(',')[1]);
        reader.readAsDataURL(blob);
      });


      const result = await fetchWithRetry(
        \`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-09-2025:generateContent?key=\${apiKey}\`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{
              role: "user",
              parts: [
                { text: prompt },
                { inlineData: { mimeType: "image/png", data: base64Data } }
              ]
            }]
          })
        }
      );


      const text = result.candidates?.[0]?.content?.parts?.[0]?.text?.toLowerCase().trim();
      return text.includes('true');
    } catch (error) {
      return false;
    }
  };


  const fetchAndFilterImages = async (pageNum) => {
    if (loading || isAnalyzing || isPaused) return;
    
    try {
      setLoading(true);
      setIsAnalyzing(true);
      
      const response = await fetch(\`https://picsum.photos/v2/list?page=\${pageNum}&limit=40\`);
      const rawData = await response.json();
      
      if (rawData.length === 0) {
        setHasMore(false);
        return;
      }


      const filteredResults = [];


      for (let i = 0; i < rawData.length; i += chunkSize) {
        if (isPaused) break;
        const chunk = rawData.slice(i, i + chunkSize);
        const chunkPromises = chunk.map(async (item) => {
          const analyzeUrl = \`https://picsum.photos/id/\${item.id}/200/200\`;
          const isMatch = await analyzeImage(analyzeUrl);
          return isMatch ? item : null;
        });


        const chunkResults = await Promise.all(chunkPromises);
        filteredResults.push(...chunkResults.filter(item => item !== null));
      }


      setImages(prev => [...prev, ...filteredResults]);
      
      if (filteredResults.length === 0 && hasMore && !isPaused) {
        setPage(prev => prev + 1);
      }
    } catch (error) {
      console.error("Error:", error);
    } finally {
      setLoading(false);
      setIsAnalyzing(false);
    }
  };


  useEffect(() => {
    fetchAndFilterImages(page);
  }, [page, isPaused]);


  const lastImageElementRef = useCallback(node => {
    if (loading || isAnalyzing || isPaused) return;
    if (observer.current) observer.current.disconnect();
    
    observer.current = new IntersectionObserver(entries => {
      if (entries[0].isIntersecting && hasMore) {
        setPage(prevPage => prevPage + 1);
      }
    });
    
    if (node) observer.current.observe(node);
  }, [loading, isAnalyzing, hasMore, isPaused]);


  const resetGallery = () => {
    setImages([]);
    setPage(1);
    setHasMore(true);
    setShowSettings(false);
  };


  return (
    <div className="min-h-screen bg-[#0a0a0c] text-slate-200 font-sans selection:bg-blue-500/30">
      <header className="sticky top-0 z-30 bg-[#0a0a0c]/80 backdrop-blur-xl border-b border-white/5 py-4 px-8">
        <div className="max-w-[1600px] mx-auto flex items-center justify-between">
          <div className="flex items-center gap-4">
            <div className="bg-gradient-to-br from-blue-400 to-indigo-600 p-2.5 rounded-2xl shadow-lg shadow-blue-500/20">
              <Sparkles className="text-white w-5 h-5" />
            </div>
            <div>
              <h1 className="text-lg font-bold tracking-tight text-white">Curator AI</h1>
              <div className="flex items-center gap-2 mt-0.5">
                <div className={\`w-1.5 h-1.5 rounded-full \${isPaused ? 'bg-slate-500' : 'bg-blue-400 animate-pulse'}\`} />
                <p className="text-[10px] text-slate-400 font-bold uppercase tracking-[0.1em] text-white">{\`\${isPaused ? 'Engine Paused' : 'Live Discovery'}\`}</p>
              </div>
            </div>
          </div>


          <div className="flex items-center gap-2 bg-white/5 p-1.5 rounded-2xl border border-white/5">
            <button 
              onClick={() => setIsPaused(!isPaused)}
              className={\`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all \${isPaused ? 'bg-white text-black' : 'text-slate-400 hover:text-white'}\`}
            >
              {isPaused ? <><Play size={14} fill="currentColor" /> Resume</> : <><div className="flex gap-1"><div className="w-1 h-3.5 bg-current rounded-full" /><div className="w-1 h-3.5 bg-current rounded-full" /></div> Pause</>}
            </button>
            <button 
              onClick={() => setShowSettings(!showSettings)}
              className={\`p-2 rounded-xl transition-all \${showSettings ? 'bg-blue-500 text-white' : 'text-slate-400 hover:text-white hover:bg-white/5'}\`}
            >
              <Settings2 size={18} />
            </button>
          </div>
        </div>
      </header>


      {showSettings && (
        <div className="fixed inset-x-0 top-[73px] z-20 bg-[#0d0d0f] border-b border-white/5 p-8 animate-in slide-in-from-top duration-500 ease-out shadow-2xl">
          <div className="max-w-4xl mx-auto space-y-8">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
              <div className="space-y-3">
                <label className="text-[11px] font-black text-blue-400 uppercase tracking-widest">Target Subject</label>
                <textarea 
                  value={filterCriteria}
                  onChange={(e) => setFilterCriteria(e.target.value)}
                  className="w-full bg-white/5 border border-white/10 rounded-2xl p-4 text-sm text-white focus:border-blue-500 focus:ring-1 focus:ring-blue-500 outline-none transition-all h-32 resize-none"
                />
              </div>
              <div className="space-y-6">
                <div className="space-y-3">
                  <label className="text-[11px] font-black text-blue-400 uppercase tracking-widest">Processing Speed</label>
                  <div className="grid grid-cols-3 gap-2">
                    {[1, 5, 10].map((size) => (
                      <button
                        key={size}
                        onClick={() => setChunkSize(size)}
                        className={\`py-3 rounded-xl text-xs font-bold border transition-all \${chunkSize === size ? 'bg-blue-500 border-blue-500 text-white' : 'bg-white/5 border-white/5 text-slate-400 hover:border-white/20'}\`}
                      >
                        {size === 1 ? 'Careful' : size === 5 ? 'Balanced' : 'Turbo'}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="pt-2">
                  <button 
                    onClick={resetGallery}
                    className="w-full flex items-center justify-center gap-2 bg-red-500/10 text-red-400 border border-red-500/20 hover:bg-red-500 hover:text-white py-4 rounded-2xl text-xs font-black transition-all uppercase tracking-widest"
                  >
                    <Trash2 size={14} /> Rebuild Library
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}


      <main className="max-w-[1600px] mx-auto p-8">
        <div className="mb-10 flex items-center justify-between">
          <div className="space-y-1">
            <h2 className="text-2xl font-bold text-white tracking-tight">Curated Feed</h2>
            <div className="flex items-center gap-4 text-[11px] font-bold text-slate-500 uppercase tracking-[0.2em]">
              <span className="flex items-center gap-1.5"><Zap size={12} className="text-blue-400" /> {images.length} Matches Found</span>
              <span className="w-1 h-1 rounded-full bg-slate-700" />
              <span>Page {page}</span>
            </div>
          </div>
        </div>


        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-6">
          {images.map((image, index) => {
            const isLastElement = images.length === index + 1;
            const fullUrl = \`https://picsum.photos/id/\${image.id}/2500/1800\`;
            
            return (
              <div 
                key={\`\${image.id}-\${index}\`}
                ref={isLastElement ? lastImageElementRef : null}
                onClick={() => copyToClipboard(fullUrl, image.id)}
                className="group relative aspect-[4/5] bg-neutral-900 rounded-[2rem] overflow-hidden transition-all duration-700 cursor-pointer"
              >
                <img
                  src={\`https://picsum.photos/id/\${image.id}/800/1000\`}
                  alt={\`Photo by \${image.author}\`}
                  className="w-full h-full object-cover transition-all duration-1000 group-hover:scale-110 group-hover:rotate-1"
                  loading="lazy"
                />
 
                <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity duration-500 flex items-center justify-center">
                  <div className="w-20 h-20 bg-white/10 backdrop-blur-xl rounded-full flex items-center justify-center border border-white/20 scale-50 group-hover:scale-100 transition-transform duration-500">
                    {copyStatus === image.id ? (
                      <CheckCircle2 className="text-blue-400" size={32} />
                    ) : (
                      <Copy className="text-white" size={32} />
                    )}
                  </div>
                </div>


                <div className="absolute bottom-0 inset-x-0 p-8 translate-y-4 group-hover:translate-y-0 transition-all duration-500 opacity-0 group-hover:opacity-100">
                  <div className="flex items-end justify-between">
                    <div className="space-y-1">
                      <p className="text-[10px] font-black text-blue-400 uppercase tracking-widest">ID {image.id}</p>
                      <h3 className="text-white font-bold text-lg leading-tight">{image.author}</h3>
                    </div>
                    <button 
                      onClick={(e) => handleExpand(e, fullUrl)}
                      className="bg-white/10 hover:bg-white/20 backdrop-blur-md p-2 rounded-xl border border-white/10 transition-colors"
                      title="Open full resolution"
                    >
                       <Maximize2 size={16} className="text-white" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>


        <div className="py-32 flex flex-col items-center justify-center">
          {(loading || isAnalyzing) && !isPaused ? (
            <div className="flex flex-col items-center gap-6">
              <div className="relative">
                <Loader2 className="w-12 h-12 text-blue-500 animate-spin" strokeWidth={1.5} />
                <div className="absolute inset-0 bg-blue-500/20 blur-xl animate-pulse rounded-full" />
              </div>
              <div className="text-center space-y-2">
                <p className="text-xs font-black text-white uppercase tracking-[0.3em]">Neural Analysis Active</p>
                <p className="text-slate-500 text-[10px] font-mono italic max-w-xs mx-auto opacity-60 text-white">Scanning library for patterns matching your parameters...</p>
              </div>
            </div>
          ) : images.length === 0 && !isPaused ? (
            <div className="text-slate-600 text-center animate-pulse space-y-4">
               <div className="w-px h-12 bg-gradient-to-b from-transparent via-slate-700 to-transparent mx-auto" />
               <p className="text-[10px] font-black uppercase tracking-[0.5em] text-white">Initializing Network</p>
            </div>
          ) : !hasMore ? (
            <div className="text-slate-700 font-black text-[10px] uppercase tracking-[0.4em] pt-12 text-white">Registry Exhausted</div>
          ) : null}
        </div>
      </main>


      {copyStatus && (
        <div className="fixed bottom-10 left-1/2 -translate-x-1/2 z-50 animate-in zoom-in slide-in-from-bottom-4 duration-500">
          <div className="bg-blue-600 text-white px-8 py-4 rounded-2xl font-bold text-xs flex items-center gap-4 shadow-[0_20px_50px_rgba(37,99,235,0.3)] border border-blue-400/20">
            <div className="bg-white/20 p-1.5 rounded-lg">
              <CheckCircle2 size={16} />
            </div>
            LINK SECURED TO CLIPBOARD
          </div>
        </div>
      )}


      {(loading || isAnalyzing) && images.length > 0 && (
        <div className="fixed bottom-10 right-10 z-50">
          <div className="bg-[#121214] border border-white/5 pl-4 pr-6 py-3 rounded-2xl flex items-center gap-4 shadow-2xl">
            <div className="relative flex">
              <div className="w-2 h-2 bg-blue-500 rounded-full animate-ping absolute" />
              <div className="w-2 h-2 bg-blue-500 rounded-full relative" />
            </div>
            <span className="text-[10px] font-black text-white uppercase tracking-widest">Scanning P.{page}</span>
          </div>
        </div>
      )}
    </div>
  );
};


export default App;`,
};


// Execution logic
console.log('🚀 Starting project generation...');


Object.entries(projectFiles).forEach(([filePath, content]) => {
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir) && dir !== '.') {
    fs.mkdirSync(dir, { recursive: true });
  }
  fs.writeFileSync(filePath, content);
  console.log(`✅ Created: ${filePath}`);
});


console.log('\n✨ Project ready! Now run:');
console.log('1. npm install');
console.log('2. npm run dev');