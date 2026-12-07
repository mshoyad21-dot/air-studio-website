# Air Studio — Smart AI Assistant (v2)

OpenRouter API (অটো-ফলব্যাকসহ), Firebase Google Login এবং Cloudflare Workers-এর সমন্বয়ে তৈরি আধুনিক মডুলার এআই ওয়েবসাইট।

## ফাইল কাঠামো
- `wrangler.jsonc` — Cloudflare Workers + Static Assets কনফিগারেশন
- `src/index.js` — মূল Worker রাউটার
- `src/auth.js` — Firebase ID টোকেন ভেরিফিকেশন (Web Crypto API)
- `src/models.js` — আপনার সব ফ্রি মডেলের তালিকা ও ক্যাটাগরি-ভিত্তিক ফলব্যাক চেইন
- `src/openrouter.js` — OpenRouter প্রক্সি ও অটো-সুইচ ইঞ্জিন
- `public/index.html`, `public/css/`, `public/js/` — গ্লাসমরফিক UI, মার্কডাউন রেন্ডারার, ভয়েস চ্যাট ও Firebase Auth

## ডিপ্লয় করার নির্দেশনা
1. জিপ ফাইলটি **Unzip** করে ভেতরের সব ফাইল GitHub রিপোজিটরিতে আপলোড করুন।
2. **Firebase Console** -> **Authentication** -> **Settings** -> **Authorized domains**-এ `airstudio.salmaakter979445.workers.dev` যোগ করুন।
3. **Cloudflare Dashboard** -> **Workers & Pages**-এ `OPENROUTER_API_KEY` Secret হিসেবে সেট করা আছে কি না নিশ্চিত করে ডিপ্লয় করুন।
