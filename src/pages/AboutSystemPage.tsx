import React from 'react';
import { ExternalLink, Mail, Phone, ShieldCheck } from 'lucide-react';

export const AboutSystemPage: React.FC = () => {
  return (
    <div className="max-w-4xl space-y-6">
      <div className="bg-[#0B1F3A] text-white rounded-xl p-6 sm:p-8 border border-[#C89B3C]/40">
        <p className="text-xs font-medium text-[#D4AF37]">
          POLICE DEPOT 1 JHS · ACCRA–TESANO, GREATER ACCRA, GHANA
        </p>
        <h2 className="font-display text-2xl sm:text-3xl font-bold mt-1">DEPOT SCHOLAR360</h2>
        <p className="text-sm text-slate-300 mt-1">
          Smart Assessment. Accurate Results. Better Education.
        </p>
        <p className="text-sm text-slate-200 mt-4 leading-relaxed">
          DEPOT SCHOLAR360 is an intelligent, production-grade school academic management,
          assessment, Best Six intelligence, dual ranking, A4 report card generation, attendance,
          WhatsApp parent delivery, and academic analytics ecosystem engineered specifically for
          Police Depot 1 Junior High School.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-[#101E33] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-3">
          <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
            Project Preparation & Developer Attribution
          </h3>
          <div className="text-sm space-y-1">
            <p className="font-semibold text-[#0B1F3A] dark:text-[#D4AF37]">
              Amponsah Dennis, MIT
            </p>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              Founder & Lead AI Trainer · D.A ROYAL XPRESS
            </p>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              DESIGN • BRAND • PRINT • INNOVATE · Learn • Build • Innovate
            </p>
          </div>
          <ul className="text-xs text-slate-600 dark:text-slate-300 space-y-1 pt-2 border-t border-slate-100 dark:border-slate-800">
            <li>• AI Educator</li>
            <li>• Educational Technology Specialist</li>
            <li>• IT Professional</li>
            <li>• Graphic Communication Specialist</li>
            <li>• Software and Digital Solutions Developer</li>
          </ul>
        </div>

        <div className="bg-white dark:bg-[#101E33] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-3">
          <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
            Official Development Contact Information
          </h3>
          <div className="space-y-2.5 text-xs text-slate-600 dark:text-slate-300">
            <p className="flex items-center gap-2">
              <Mail className="w-4 h-4 text-[#C89B3C] shrink-0" />
              <span>daroyalenterprise@gmail.com</span>
            </p>
            <p className="flex items-center gap-2">
              <Mail className="w-4 h-4 text-[#C89B3C] shrink-0" />
              <span>amponsahd9@gmail.com / daroyalxpressgh@gmail.com</span>
            </p>
            <p className="flex items-center gap-2 font-mono">
              <Phone className="w-4 h-4 text-[#C89B3C] shrink-0" />
              <span>+233 245 929 496 / +233 241 327 771</span>
            </p>
            <p className="flex items-center gap-2">
              <ExternalLink className="w-4 h-4 text-[#C89B3C] shrink-0" />
              <a
                href="https://d-a-royal-xpress-technology-innovation-96646078177.europe-west2.run.app"
                target="_blank"
                rel="noreferrer"
                className="text-[#0B1F3A] dark:text-[#D4AF37] hover:underline truncate"
              >
                D.A ROYAL XPRESS Official Website
              </a>
            </p>
          </div>

          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
            <p>Development Organisation: D.A ROYAL XPRESS</p>
            <p className="font-mono mt-0.5">GitHub & Supabase Org: daroyalenterprise-gh</p>
          </div>
        </div>
      </div>

      <div className="bg-white dark:bg-[#101E33] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-2 text-xs text-slate-600 dark:text-slate-300">
        <div className="flex items-center gap-2 font-semibold text-slate-900 dark:text-white">
          <ShieldCheck className="w-4 h-4 text-emerald-600" />
          <span>Data Protection, Security & Intellectual Property</span>
        </div>
        <p>
          DEPOT SCHOLAR360 enforces role-based access control, server-side authorization, score
          modification audit trails, and confidential student record governance aligned with the
          Ghana Data Protection Act, 2012 (Act 843).
        </p>
        <p className="pt-2 font-medium text-slate-800 dark:text-slate-200">
          System Release 1.0 · Copyright © {new Date().getFullYear()} D.A ROYAL XPRESS (Amponsah
          Dennis, MIT). Prepared for Police Depot 1 JHS, Accra–Tesano, Ghana.
        </p>
      </div>
    </div>
  );
};
