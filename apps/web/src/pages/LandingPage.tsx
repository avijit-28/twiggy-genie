import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Mic, Search } from 'lucide-react';
import { BrandWordmark } from '../components/Layout';
import { RevealOnScroll } from '../components/RevealOnScroll';
import { VegMark } from '../components/VegMark';

const HOW_IT_WORKS = [
  {
    title: 'Say it',
    desc: 'Name a dish, a budget or a time. Genie asks one question if it needs to.',
  },
  {
    title: 'Check it',
    desc: 'You see the dishes, the total, the address and the arrival time.',
  },
  {
    title: 'Say yes',
    desc: 'Nothing is ordered until you approve. Then track it live.',
  },
];

const POPULAR_DISHES = [
  { name: 'Paneer Butter Masala', price: 249, image: '/images/paneer-dish.jpg' },
  { name: 'Masala Dosa', price: 199, image: '/images/dosa-dish.jpg' },
  { name: 'Veg Biryani', price: 279, image: '/images/biryani-hero.jpg' },
  { name: 'Dal Makhani', price: 199, image: '/images/dal-dish.jpg' },
];

export function LandingPage() {
  const navigate = useNavigate();
  const [craving, setCraving] = useState('');

  function onStart(e?: React.FormEvent) {
    e?.preventDefault();
    navigate('/signup');
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#FFF8F1] text-[#1F1512] animate-page-enter">
      {/* Top Header */}
      <header className="sticky top-0 z-30 bg-[#FFF8F1]/95 backdrop-blur border-b border-[#F0E3D8]">
        <div className="max-w-[1160px] mx-auto px-4 lg:px-8 h-16 flex items-center justify-between gap-4">
          <Link to="/" className="shrink-0">
            <BrandWordmark />
          </Link>
          <div className="flex items-center gap-2.5">
            <Link
              to="/login"
              className="rounded-full border border-[#F0E3D8] bg-white px-5 py-1.5 text-xs font-semibold text-[#1F1512] hover:border-[#F4600C] transition-colors"
            >
              Log in
            </Link>
            <Link
              to="/signup"
              className="rounded-full bg-[#F4600C] px-5 py-1.5 text-xs font-semibold text-white hover:bg-[#d95308] transition-colors"
            >
              Sign up
            </Link>
          </div>
        </div>
      </header>

      {/* Dark Hero Banner */}
      <section className="relative bg-[#1B1411] text-white overflow-hidden">
        <img
          src="/images/biryani-hero.jpg"
          alt="Warm spiced Indian biryani"
          className="absolute right-0 top-0 h-full w-full md:w-3/5 object-cover opacity-55 md:opacity-80"
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(90deg, #1B1411 0%, #1B1411 42%, rgba(27,20,17,0.78) 70%, rgba(27,20,17,0.25) 100%)',
          }}
        />
        <div className="relative max-w-[1160px] mx-auto px-4 lg:px-8 py-14 lg:py-20">
          <div className="max-w-lg space-y-5 animate-hero-enter">
            <h1 className="font-serif-brand text-3xl lg:text-5xl leading-tight">
              Tell Genie what you want to eat
            </h1>
            <p className="text-sm text-[#E7D8CD] leading-relaxed">
              Order by typing or talking, in English or Hinglish. Your diet and allergies are checked before anything reaches your cart.
            </p>

            <form onSubmit={onStart} className="relative flex items-center">
              <input
                type="text"
                value={craving}
                onChange={(e) => setCraving(e.target.value)}
                placeholder="Something spicy under ₹300, no peanuts"
                className="w-full rounded-full bg-white text-[#1F1512] pl-5 pr-24 py-3 text-sm placeholder:text-[#75665F] focus:outline-none focus:ring-2 focus:ring-[#F4600C]"
              />
              <div className="absolute right-1.5 flex items-center gap-1">
                <button
                  type="button"
                  aria-label="Start voice ordering"
                  onClick={() => navigate('/signup')}
                  className="h-9 w-9 rounded-full text-[#F4600C] flex items-center justify-center hover:bg-[#FFF8F1] transition-colors"
                >
                  <Mic className="h-4 w-4" />
                </button>
                <button
                  type="submit"
                  aria-label="Submit craving"
                  className="h-9 w-9 rounded-full bg-[#F4600C] text-white flex items-center justify-center hover:bg-[#d95308] transition-colors"
                >
                  <Search className="h-4 w-4" />
                </button>
              </div>
            </form>

            <div className="flex flex-wrap items-center gap-3">
              <Link
                to="/signup"
                className="rounded-full bg-[#F4600C] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#d95308] transition-colors"
              >
                Start ordering
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* How it works */}
      <section className="max-w-[1160px] mx-auto w-full px-4 lg:px-8 py-12 space-y-5">
        <h2 className="font-serif-brand text-2xl text-[#1F1512]">How it works</h2>
        <div className="grid md:grid-cols-3 gap-4">
          {HOW_IT_WORKS.map((step, idx) => (
            <RevealOnScroll key={step.title} delayMs={idx * 80}>
              <div className="rounded-2xl bg-white border border-[#F0E3D8] p-5 shadow-sm card-lift h-full">
                <h3 className="font-semibold text-sm text-[#1F1512]">{step.title}</h3>
                <p className="text-xs text-[#75665F] mt-1.5 leading-relaxed">{step.desc}</p>
              </div>
            </RevealOnScroll>
          ))}
        </div>
      </section>

      {/* Popular dishes */}
      <section className="max-w-[1160px] mx-auto w-full px-4 lg:px-8 pb-14 space-y-5">
        <h2 className="font-serif-brand text-2xl text-[#1F1512]">Popular dishes</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {POPULAR_DISHES.map((dish, idx) => (
            <RevealOnScroll key={dish.name} delayMs={idx * 70}>
              <div className="rounded-2xl bg-white border border-[#F0E3D8] overflow-hidden shadow-sm flex flex-col h-full card-lift">
                <div className="h-36 overflow-hidden">
                  <img
                    src={dish.image}
                    alt={dish.name}
                    className="h-full w-full object-cover transition-transform duration-300 hover:scale-105"
                  />
                </div>
                <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                  <div className="flex items-center gap-1.5">
                    <VegMark dietClass="veg" />
                    <span className="font-semibold text-sm text-[#1F1512] truncate">
                      {dish.name}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-sm text-[#1F1512]">₹{dish.price}</span>
                    <Link
                      to="/login"
                      className="rounded-full bg-[#F4600C] px-4 py-1.5 text-xs font-bold text-white hover:bg-[#d95308] transition-colors"
                    >
                      Log in to order
                    </Link>
                  </div>
                </div>
              </div>
            </RevealOnScroll>
          ))}
        </div>
      </section>

      {/* Order from your own AI assistant */}
      <section className="bg-[#1B1411] text-white py-14">
        <RevealOnScroll className="max-w-[1160px] mx-auto px-4 lg:px-8 grid md:grid-cols-2 gap-8 items-center">
          <div className="space-y-4">
            <h2 className="font-serif-brand text-2xl lg:text-3xl leading-snug">
              Order from your own AI assistant
            </h2>
            <p className="text-sm text-[#E7D8CD]">
              Connect Claude, Cursor or any MCP client to Twiggy with your personal token.
            </p>
            <Link
              to="/connect"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#F4600C] hover:underline"
            >
              <span>View MCP setup</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          <div className="rounded-2xl bg-[#2E2522] border border-[#FFF8F1]/10 p-5 font-mono text-xs text-[#E7D8CD] leading-relaxed">
            <div>You: order a veg biryani for me</div>
            <div>Assistant: ₹279, about 30 minutes.</div>
            <div>Shall I place it?</div>
            <div className="text-[#F4600C] font-semibold mt-1">You: yes</div>
          </div>
        </RevealOnScroll>
      </section>

      {/* Hungry CTA */}
      <section className="max-w-[1160px] mx-auto w-full px-4 lg:px-8 py-14 text-center space-y-4">
        <RevealOnScroll className="space-y-4">
          <h2 className="font-serif-brand text-3xl text-[#1F1512]">Hungry?</h2>
          <Link
            to="/signup"
            className="inline-block rounded-full bg-[#F4600C] px-7 py-3 text-sm font-semibold text-white hover:bg-[#d95308] transition-colors"
          >
            Create your account
          </Link>
        </RevealOnScroll>
      </section>

      {/* Footer */}
      <footer className="border-t border-[#F0E3D8] py-6 text-xs text-[#75665F]">
        <div className="max-w-[1160px] mx-auto px-4 lg:px-8 space-y-1">
          <div className="font-medium text-[#1F1512]">Twiggy Genie, ordering in 6 cities</div>
          <div>
            Allergen details come from restaurants. For a severe allergy, check with them.
          </div>
        </div>
      </footer>
    </div>
  );
}
