import type { LibrarySettings } from './types';

export const DEFAULT_LIBRARY_SETTINGS: Omit<
  LibrarySettings,
  'id' | 'created_date' | 'updated_date' | 'created_by_id'
> = {
  libraryName: 'LibroFlow Study Library',
  logoUrl: '',
  address: '42 Academic Plaza, Civil Lines, New Delhi 110054',
  phone: '+91 98110 42080',
  email: 'admissions@libroflow.edu.in',
  hoursText: 'Mon – Sun · 6:00 AM to 11:00 PM',
  heroTitle: 'A focused space to learn, read and achieve more.',
  heroSubtitle:
    'Quiet study spaces, dependable facilities, real-time attendance tracking and flexible membership options designed for serious learners.',
  heroImage: '',
  apkUrl: '',
  about:
    'We are a single-location study library built for students who want a calm, distraction-free place to prepare. Ergonomic study desks, high-speed fiber internet, quiet reading zones, and transparent digital membership tracking make every study session effortless. Update this introduction anytime from the Admin Panel.',
  rules: [
    'Maintain complete silence inside the reading hall and keep devices on silent mode.',
    'Carry your digital Library ID and mark attendance on entry and exit using the entrance QR code.',
    'Keep study desks, personal belongings, and shared facilities tidy at all times.',
    'Respect the daily permitted study hours of your selected membership plan.',
  ].join('\n'),
  facilities: [
    {
      title: 'Silent study halls',
      text: 'Individually partitioned oak desks with warm task lamps and ergonomic seating.',
    },
    {
      title: 'Wi-Fi and charging',
      text: 'Dedicated power socket at every seat with high-speed dual-band study Wi-Fi.',
    },
    {
      title: 'Reference shelves',
      text: 'Curated competitive exam journals, daily newspapers, and quiet reading tables.',
    },
    {
      title: 'Drinking water',
      text: 'RO purified cold and warm drinking water dispensers with hygienic refreshment corners.',
    },
  ],
  faqs: [
    {
      q: 'How do I join the library?',
      a: 'Click Apply for Membership anywhere on the website, choose your preferred study plan, and submit your online application. Our administration team reviews applications promptly and sends your Library ID invitation upon approval.',
    },
    {
      q: 'How do I mark attendance?',
      a: 'Sign in to the Student Portal, verify your location at the library entrance, and scan the daily QR code displayed at the desk on both entry and exit.',
    },
    {
      q: 'Can I upgrade or switch my membership plan later?',
      a: 'Yes. Visit the desk or speak with the library administrator to switch between 4-hour, 8-hour, or quarterly study plans at any time.',
    },
  ],
  sections: {
    about: true,
    facilities: true,
    membership: true,
    rules: true,
    faqs: true,
    notices: true,
    contact: true,
  },
  latitude: 28.6814,
  longitude: 77.2225,
  geofenceRadius: 50,
  minAccuracy: 100,
  gpsEnabled: true,
  qrValidityDays: 30,
  lateAfterTime: '10:00',
  openTime: '06:00',
  closeTime: '23:00',
  timeZone: 'Asia/Kolkata',
  smtpHost: '',
  smtpPort: 587,
  smtpUser: '',
  smtpPass: '',
  smtpFrom: '',
};
