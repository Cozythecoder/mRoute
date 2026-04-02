/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./app/**/*.{vue,ts,tsx}",
    "./src/**/*.{vue,js,ts,tsx}",
    "./components/**/*.{vue,js,ts}",
    "./layouts/**/*.{vue,js,ts}",
  ],
  darkMode: 'class',
  theme: {
    extend: {
      // ============================================
      // COLOR SYSTEM - Dark Mode First
      // ============================================
      colors: {
        // Primary - Cyan to Blue gradient accent
        primary: {
          DEFAULT: '#06b6d4', // cyan-500
          50: '#ecfeff',
          100: '#cffafe',
          200: '#a5f3fc',
          300: '#67e8f9',
          400: '#22d3ee',
          500: '#06b6d4',
          600: '#0891b2',
          700: '#0e7490',
          800: '#155e75',
          900: '#164e63',
          950: '#083344',
        },
        // Secondary - Blue scale
        secondary: {
          DEFAULT: '#3b82f6', // blue-500
          50: '#eff6ff',
          100: '#dbeafe',
          200: '#bfdbfe',
          300: '#93c5fd',
          400: '#60a5fa',
          500: '#3b82f6',
          600: '#2563eb',
          700: '#1d4ed8',
          800: '#1e40af',
          900: '#1e3a8a',
          950: '#172554',
        },
        // Accent - Purple for highlights
        accent: {
          DEFAULT: '#a855f7', // purple-500
          purple: {
            DEFAULT: '#a855f7',
            50: '#faf5ff',
            100: '#f3e8ff',
            200: '#e9d5ff',
            300: '#d8b4fe',
            400: '#c084fc',
            500: '#a855f7',
            600: '#9333ea',
            700: '#7e22ce',
            800: '#6b21a8',
            900: '#581c87',
            950: '#3b0764',
          },
          emerald: {
            DEFAULT: '#10b981',
            50: '#ecfdf5',
            100: '#d1fae5',
            200: '#a7f3d0',
            300: '#6ee7b7',
            400: '#34d399',
            500: '#10b981',
            600: '#059669',
            700: '#047857',
            800: '#065f46',
            900: '#064e3b',
            950: '#022c22',
          },
          amber: {
            DEFAULT: '#f59e0b',
            50: '#fffbeb',
            100: '#fef3c7',
            200: '#fde68a',
            300: '#fcd34d',
            400: '#fbbf24',
            500: '#f59e0b',
            600: '#d97706',
            700: '#b45309',
            800: '#92400e',
            900: '#78350f',
            950: '#451a03',
          },
          gray: {
            DEFAULT: '#64748b',
            50: '#f8fafc',
            100: '#f1f5f9',
            200: '#e2e8f0',
            300: '#cbd5e1',
            400: '#94a3b8',
            500: '#64748b',
            600: '#475569',
            700: '#334155',
            800: '#1e293b',
            900: '#0f172a',
            950: '#020617',
          },
        },
        // Background - Deep sophisticated dark
        background: {
          DEFAULT: '#0a0a0f',      // Deepest background
          secondary: '#12121a',      // Secondary background
          tertiary: '#1a1a25',       // Tertiary/elevated
          elevated: '#242430',       // Cards, panels
          'elevated-hover': '#2a2a38',
        },
        // Surface - Glassmorphism surfaces
        surface: {
          DEFAULT: 'rgba(26, 26, 37, 0.6)',
          secondary: 'rgba(36, 36, 48, 0.8)',
          tertiary: 'rgba(42, 42, 56, 0.9)',
          elevated: 'rgba(26, 26, 37, 0.95)',
          glass: 'rgba(18, 18, 26, 0.7)',
          'glass-hover': 'rgba(26, 26, 37, 0.85)',
        },
        // Text - High contrast grays
        text: {
          primary: '#f8fafc',      // slate-50 - headings
          secondary: '#cbd5e1',    // slate-300 - body
          tertiary: '#94a3b8',     // slate-400 - muted
          muted: '#64748b',        // slate-500 - disabled
          inverse: '#0f172a',    // slate-900 - for light surfaces
        },
        // Border - Subtle borders for dark mode
        border: {
          DEFAULT: 'rgba(148, 163, 184, 0.15)',  // subtle slate
          subtle: 'rgba(148, 163, 184, 0.1)',
          strong: 'rgba(148, 163, 184, 0.25)',
          focus: '#06b6d4',
          glow: 'rgba(6, 182, 212, 0.5)',
        },
        // Status colors
        success: {
          DEFAULT: '#10b981',
          light: '#34d399',
          dark: '#059669',
          glow: 'rgba(16, 185, 129, 0.4)',
        },
        warning: {
          DEFAULT: '#f59e0b',
          light: '#fbbf24',
          dark: '#d97706',
          glow: 'rgba(245, 158, 11, 0.4)',
        },
        error: {
          DEFAULT: '#ef4444',
          light: '#f87171',
          dark: '#dc2626',
          glow: 'rgba(239, 68, 68, 0.4)',
        },
        info: {
          DEFAULT: '#06b6d4',
          light: '#22d3ee',
          dark: '#0891b2',
          glow: 'rgba(6, 182, 212, 0.4)',
        },
        // Gradients (for reference/use with bg-gradient)
        gradient: {
          primary: '#06b6d4',      // cyan-500
          'primary-end': '#3b82f6', // blue-500
        },
      },

      // ============================================
      // TYPOGRAPHY
      // ============================================
      fontFamily: {
        sans: ['Inter', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'Roboto', 'sans-serif'],
        mono: ['Geist Mono', 'SF Mono', 'Monaco', 'Cascadia Code', 'monospace'],
        display: ['Inter', 'sans-serif'],
      },
      fontSize: {
        xs: ['0.75rem', { lineHeight: '1rem' }],
        sm: ['0.875rem', { lineHeight: '1.25rem' }],
        base: ['1rem', { lineHeight: '1.5rem' }],
        lg: ['1.125rem', { lineHeight: '1.75rem' }],
        xl: ['1.25rem', { lineHeight: '1.75rem' }],
        '2xl': ['1.5rem', { lineHeight: '2rem' }],
        '3xl': ['1.875rem', { lineHeight: '2.25rem' }],
        '4xl': ['2.25rem', { lineHeight: '2.5rem', letterSpacing: '-0.02em' }],
        '5xl': ['3rem', { lineHeight: '1', letterSpacing: '-0.02em' }],
      },
      fontWeight: {
        normal: '400',
        medium: '500',
        semibold: '600',
        bold: '700',
        extrabold: '800',
      },
      letterSpacing: {
        tighter: '-0.05em',
        tight: '-0.025em',
        normal: '0',
        wide: '0.025em',
      },

      // ============================================
      // SPACING
      // ============================================
      spacing: {
        '0': '0px',
        '0.5': '0.125rem',  // 2px
        '1': '0.25rem',     // 4px
        '1.5': '0.375rem',  // 6px
        '2': '0.5rem',      // 8px
        '2.5': '0.625rem',  // 10px
        '3': '0.75rem',     // 12px
        '3.5': '0.875rem',  // 14px
        '4': '1rem',        // 16px
        '5': '1.25rem',     // 20px
        '6': '1.5rem',      // 24px
        '7': '1.75rem',     // 28px
        '8': '2rem',        // 32px
        '9': '2.25rem',     // 36px
        '10': '2.5rem',     // 40px
        '11': '2.75rem',    // 44px
        '12': '3rem',       // 48px
        '14': '3.5rem',     // 56px
        '16': '4rem',       // 64px
        '20': '5rem',       // 80px
        '24': '6rem',       // 96px
        '28': '7rem',       // 112px
        '32': '8rem',       // 128px
        '36': '9rem',       // 144px
        '40': '10rem',      // 160px
        '44': '11rem',      // 176px
        '48': '12rem',      // 192px
        '52': '13rem',      // 208px
        '56': '14rem',      // 224px
        '60': '15rem',      // 240px
        '64': '16rem',      // 256px
      },

      // ============================================
      // BORDER RADIUS
      // ============================================
      borderRadius: {
        none: '0',
        xs: '0.25rem',      // 4px
        sm: '0.375rem',     // 6px
        DEFAULT: '0.5rem',  // 8px
        md: '0.5rem',       // 8px
        lg: '0.75rem',      // 12px
        xl: '1rem',         // 16px
        '2xl': '1.25rem',   // 20px
        '3xl': '1.5rem',    // 24px
        '4xl': '2rem',      // 32px
        full: '9999px',
      },

      // ============================================
      // SHADOWS - Glassmorphism & Glow Effects
      // ============================================
      boxShadow: {
        // Base shadows
        xs: '0 1px 2px rgba(0, 0, 0, 0.05)',
        sm: '0 1px 2px rgba(0, 0, 0, 0.1), 0 1px 1px rgba(0, 0, 0, 0.06)',
        DEFAULT: '0 1px 3px rgba(0, 0, 0, 0.15), 0 1px 2px rgba(0, 0, 0, 0.1)',
        md: '0 4px 6px -1px rgba(0, 0, 0, 0.15), 0 2px 4px -1px rgba(0, 0, 0, 0.1)',
        lg: '0 10px 15px -3px rgba(0, 0, 0, 0.2), 0 4px 6px -2px rgba(0, 0, 0, 0.1)',
        xl: '0 20px 25px -5px rgba(0, 0, 0, 0.25), 0 10px 10px -5px rgba(0, 0, 0, 0.1)',
        '2xl': '0 25px 50px -12px rgba(0, 0, 0, 0.35)',
        inner: 'inset 0 2px 4px rgba(0, 0, 0, 0.06)',

        // Glassmorphism shadows
        glass: '0 8px 32px rgba(0, 0, 0, 0.4)',
        'glass-lg': '0 12px 48px rgba(0, 0, 0, 0.5)',
        'glass-xl': '0 16px 64px rgba(0, 0, 0, 0.6)',

        // Glow effects for active states
        'glow-sm': '0 0 8px rgba(6, 182, 212, 0.4)',
        'glow': '0 0 16px rgba(6, 182, 212, 0.5)',
        'glow-lg': '0 0 24px rgba(6, 182, 212, 0.6)',
        'glow-purple': '0 0 16px rgba(168, 85, 247, 0.5)',
        'glow-emerald': '0 0 16px rgba(16, 185, 129, 0.5)',
        'glow-amber': '0 0 16px rgba(245, 158, 11, 0.5)',
        'glow-red': '0 0 16px rgba(239, 68, 68, 0.5)',

        // Colored shadows for accent elements
        'cyan': '0 4px 14px rgba(6, 182, 212, 0.35)',
        'blue': '0 4px 14px rgba(59, 130, 246, 0.35)',
        'purple': '0 4px 14px rgba(168, 85, 247, 0.35)',
        'emerald': '0 4px 14px rgba(16, 185, 129, 0.35)',
        'amber': '0 4px 14px rgba(245, 158, 11, 0.35)',

        // Focus ring
        focus: '0 0 0 3px rgba(6, 182, 212, 0.25)',
        'focus-purple': '0 0 0 3px rgba(168, 85, 247, 0.25)',
      },

      // ============================================
      // BLUR - For glassmorphism
      // ============================================
      backdropBlur: {
        xs: '2px',
        sm: '4px',
        DEFAULT: '8px',
        md: '12px',
        lg: '16px',
        xl: '24px',
        '2xl': '40px',
        '3xl': '64px',
      },

      // ============================================
      // TRANSITIONS
      // ============================================
      transitionTimingFunction: {
        'ease-in-out': 'ease-in-out',
        'bounce': 'cubic-bezier(0.4, 0, 0.2, 1)',
        'spring': 'cubic-bezier(0.175, 0.885, 0.32, 1.275)',
        'smooth': 'cubic-bezier(0.4, 0, 0.2, 1)',
      },
      transitionDuration: {
        'fast': '150ms',
        'base': '200ms',
        'slow': '300ms',
        'slower': '400ms',
        'slowest': '500ms',
      },

      // ============================================
      // ANIMATIONS
      // ============================================
      animation: {
        // Standard animations
        'fade-in': 'fadeIn 0.3s ease-out forwards',
        'fade-out': 'fadeOut 0.2s ease-in forwards',
        'slide-up': 'slideUp 0.3s ease-out forwards',
        'slide-down': 'slideDown 0.3s ease-out forwards',
        'slide-in-right': 'slideInRight 0.3s ease-out forwards',
        'slide-in-left': 'slideInLeft 0.3s ease-out forwards',
        'scale-in': 'scaleIn 0.2s ease-out forwards',
        'scale-out': 'scaleOut 0.15s ease-in forwards',

        // Glow pulse animation
        'glow-pulse': 'glowPulse 2s ease-in-out infinite',

        // Shimmer for loading states
        'shimmer': 'shimmer 2s linear infinite',

        // Float animation for subtle motion
        'float': 'float 3s ease-in-out infinite',
        'float-slow': 'float 6s ease-in-out infinite',

        // Spin animations
        'spin-slow': 'spin 3s linear infinite',
        'spin-reverse': 'spin-reverse 2s linear infinite',

        // Pulse variants
        'pulse-slow': 'pulse 2s cubic-bezier(0.4, 0, 0.6, 1) infinite',
        'pulse-subtle': 'pulse-subtle 3s ease-in-out infinite',

        // Skeleton loading
        'skeleton': 'skeleton-loading 1.5s ease-in-out infinite',

        // Bounce
        'bounce-subtle': 'bounce-subtle 1s ease-in-out infinite',
      },

      keyframes: {
        fadeIn: {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        fadeOut: {
          '0%': { opacity: '1' },
          '100%': { opacity: '0' },
        },
        slideUp: {
          '0%': { transform: 'translateY(10px)', opacity: '0' },
          '100%': { transform: 'translateY(0)', opacity: '1' },
        },
        slideDown: {
          '0%': { transform: 'translateY(-10px)', opacity: '0' },
          '100%': { transform: 'translateY(0)', opacity: '1' },
        },
        slideInRight: {
          '0%': { transform: 'translateX(20px)', opacity: '0' },
          '100%': { transform: 'translateX(0)', opacity: '1' },
        },
        slideInLeft: {
          '0%': { transform: 'translateX(-20px)', opacity: '0' },
          '100%': { transform: 'translateX(0)', opacity: '1' },
        },
        scaleIn: {
          '0%': { transform: 'scale(0.95)', opacity: '0' },
          '100%': { transform: 'scale(1)', opacity: '1' },
        },
        scaleOut: {
          '0%': { transform: 'scale(1)', opacity: '1' },
          '100%': { transform: 'scale(0.95)', opacity: '0' },
        },
        glowPulse: {
          '0%, 100%': { boxShadow: '0 0 16px rgba(6, 182, 212, 0.4)' },
          '50%': { boxShadow: '0 0 24px rgba(6, 182, 212, 0.7)' },
        },
        shimmer: {
          '0%': { backgroundPosition: '-200% 0' },
          '100%': { backgroundPosition: '200% 0' },
        },
        float: {
          '0%, 100%': { transform: 'translateY(0)' },
          '50%': { transform: 'translateY(-6px)' },
        },
        'spin-reverse': {
          '0%': { transform: 'rotate(0deg)' },
          '100%': { transform: 'rotate(-360deg)' },
        },
        'pulse-subtle': {
          '0%, 100%': { opacity: '1' },
          '50%': { opacity: '0.7' },
        },
        'skeleton-loading': {
          '0%': { backgroundPosition: '200% 0' },
          '100%': { backgroundPosition: '-200% 0' },
        },
        'bounce-subtle': {
          '0%, 100%': { transform: 'translateY(0)' },
          '50%': { transform: 'translateY(-4px)' },
        },
      },

      // ============================================
      // Z-INDEX
      // ============================================
      zIndex: {
        '-1': '-1',
        '0': '0',
        '10': '10',
        '20': '20',
        '30': '30',
        '40': '40',
        '50': '50',
        '60': '60',
        '70': '70',
        '80': '80',
        '90': '90',
        '100': '100',
        'auto': 'auto',
      },

      // ============================================
      // OPACITY
      // ============================================
      opacity: {
        '0': '0',
        '5': '0.05',
        '10': '0.1',
        '15': '0.15',
        '20': '0.2',
        '25': '0.25',
        '30': '0.3',
        '35': '0.35',
        '40': '0.4',
        '45': '0.45',
        '50': '0.5',
        '55': '0.55',
        '60': '0.6',
        '65': '0.65',
        '70': '0.7',
        '75': '0.75',
        '80': '0.8',
        '85': '0.85',
        '90': '0.9',
        '95': '0.95',
        '100': '1',
      },

      // ============================================
      // GRADIENTS
      // ============================================
      backgroundImage: {
        'gradient-radial': 'radial-gradient(var(--tw-gradient-stops))',
        'gradient-conic': 'conic-gradient(from 180deg at 50% 50%, var(--tw-gradient-stops))',
        'gradient-primary': 'linear-gradient(135deg, #06b6d4 0%, #3b82f6 100%)',
        'gradient-dark': 'linear-gradient(180deg, #0a0a0f 0%, #12121a 100%)',
        'gradient-surface': 'linear-gradient(180deg, rgba(26, 26, 37, 0.8) 0%, rgba(18, 18, 26, 0.9) 100%)',
        'shimmer': 'linear-gradient(90deg, transparent 0%, rgba(255, 255, 255, 0.08) 50%, transparent 100%)',
      },

      // ============================================
      // SIZES
      // ============================================
      height: {
        'screen-1/2': '50vh',
        'screen-1/3': '33.333333vh',
        'screen-2/3': '66.666667vh',
        'screen-1/4': '25vh',
        'screen-3/4': '75vh',
      },
      minHeight: {
        'screen-1/2': '50vh',
        'screen-1/3': '33.333333vh',
        'screen-2/3': '66.666667vh',
      },
      maxHeight: {
        'screen-1/2': '50vh',
        'screen-3/4': '75vh',
      },
    },
  },
  plugins: [
    // Custom plugin for glassmorphism utilities
    function({ addUtilities }) {
      addUtilities({
        '.glass': {
          background: 'rgba(18, 18, 26, 0.7)',
          backdropFilter: 'blur(12px)',
          WebkitBackdropFilter: 'blur(12px)',
          border: '1px solid rgba(148, 163, 184, 0.1)',
        },
        '.glass-light': {
          background: 'rgba(26, 26, 37, 0.5)',
          backdropFilter: 'blur(8px)',
          WebkitBackdropFilter: 'blur(8px)',
        },
        '.glass-dark': {
          background: 'rgba(10, 10, 15, 0.85)',
          backdropFilter: 'blur(16px)',
          WebkitBackdropFilter: 'blur(16px)',
        },
        '.text-gradient': {
          background: 'linear-gradient(135deg, #06b6d4 0%, #3b82f6 100%)',
          WebkitBackgroundClip: 'text',
          WebkitTextFillColor: 'transparent',
          backgroundClip: 'text',
        },
        '.border-gradient': {
          border: '1px solid transparent',
          background: 'linear-gradient(#0a0a0f, #0a0a0f) padding-box, linear-gradient(135deg, #06b6d4, #3b82f6) border-box',
        },
        '.scrollbar-hide': {
          '-ms-overflow-style': 'none',
          'scrollbar-width': 'none',
          '&::-webkit-scrollbar': {
            display: 'none',
          },
        },
        '.scrollbar-thin': {
          'scrollbar-width': 'thin',
          'scrollbar-color': 'rgba(148, 163, 184, 0.3) transparent',
          '&::-webkit-scrollbar': {
            width: '6px',
            height: '6px',
          },
          '&::-webkit-scrollbar-track': {
            background: 'transparent',
          },
          '&::-webkit-scrollbar-thumb': {
            background: 'rgba(148, 163, 184, 0.3)',
            borderRadius: '3px',
          },
          '&::-webkit-scrollbar-thumb:hover': {
            background: 'rgba(148, 163, 184, 0.5)',
          },
        },
      });
    },
  ],
}
