export const fieldNames = ['patient_name', 'house_or_street', 'area_or_village', 'city']
export const locales = { en: 'en-IN', hi: 'hi-IN' }

export const patientCopy = {
  en: {
    home: 'Home', online: 'Book online', voice: 'Book by voice', staff: 'Staff login',
    navigation: 'Main navigation', language: 'Language', skip: 'Skip to content',
    portal: 'Hospital token portal', demo: 'Demo only. Do not enter real patient information.',
    hero: 'Book your hospital token for today',
    intro: 'Fill in a short form or speak in English or Hindi. Review your details and get a token for today’s queue.',
    today: 'Today’s queue', timeZone: 'India Standard Time',
    steps: 'How it works',
    instructions: [
      ['Choose how to book', 'Fill in the online form or use the voice assistant.'],
      ['Check your details', 'Review your name and full address before confirming.'],
      ['Get your token', 'Save or print the confirmation for reference.'],
    ],
    footer: 'CareLine hospital booking demo',
    onlineTitle: 'Book a token online',
    onlineIntro: 'Enter a made-up name and address for today’s booking.',
    details: 'Your details', review: 'Review your booking details',
    fields: ['Full name', 'House or street', 'Area or village', 'City'],
    next: 'Review details', edit: 'Edit details', confirm: 'Confirm and book',
    invalid: 'Enter a name and all three address fields, up to 200 characters each.',
    limited: 'Too many requests. Wait a minute and try again.',
    unavailable: 'Booking is temporarily unavailable. Try again.',
    retry: 'We couldn’t confirm your booking. Select “Confirm and book” again to check the same request.',
    conflict: 'This request could not be used. Return to your details and review them again.',
    receipt: 'Booking confirmed', token: 'Your token', date: 'Booking date', print: 'Print confirmation',
    busy: 'Please wait…', notFound: 'Page not found',
  },
  hi: {
    home: 'मुख्य पृष्ठ', online: 'ऑनलाइन बुक करें', voice: 'बोलकर बुक करें', staff: 'स्टाफ़ लॉगिन',
    navigation: 'मुख्य नेविगेशन', language: 'भाषा', skip: 'मुख्य सामग्री पर जाएँ',
    portal: 'अस्पताल टोकन पोर्टल', demo: 'यह केवल डेमो है। किसी असली मरीज़ की जानकारी न दें।',
    hero: 'आज के लिए अपना अस्पताल टोकन बुक करें',
    intro: 'छोटा फ़ॉर्म भरें या हिंदी या अंग्रेज़ी में बोलें। अपनी जानकारी जाँचें और आज की कतार का टोकन पाएँ।',
    today: 'आज की कतार', timeZone: 'भारतीय मानक समय',
    steps: 'बुकिंग कैसे करें',
    instructions: [
      ['बुकिंग का तरीका चुनें', 'ऑनलाइन फ़ॉर्म भरें या वॉइस असिस्टेंट का इस्तेमाल करें।'],
      ['अपनी जानकारी जाँचें', 'पुष्टि करने से पहले अपना नाम और पूरा पता जाँचें।'],
      ['अपना टोकन पाएँ', 'बाद में देखने के लिए पुष्टि सहेजें या प्रिंट करें।'],
    ],
    footer: 'CareLine अस्पताल बुकिंग डेमो',
    onlineTitle: 'ऑनलाइन टोकन बुक करें',
    onlineIntro: 'आज की बुकिंग के लिए काल्पनिक नाम और पता भरें।',
    details: 'आपकी जानकारी', review: 'अपनी बुकिंग की जानकारी जाँचें',
    fields: ['पूरा नाम', 'मकान या सड़क', 'इलाका या गाँव', 'शहर'],
    next: 'जानकारी जाँचें', edit: 'जानकारी बदलें', confirm: 'पुष्टि करें और बुक करें',
    invalid: 'नाम और पते के तीनों हिस्से भरें। हर हिस्से में अधिकतम 200 अक्षर लिखें।',
    limited: 'बहुत ज़्यादा अनुरोध भेजे गए हैं। एक मिनट बाद फिर कोशिश करें।',
    unavailable: 'बुकिंग अभी उपलब्ध नहीं है। फिर कोशिश करें।',
    retry: 'बुकिंग की पुष्टि नहीं हो सकी। उसी अनुरोध को जाँचने के लिए “पुष्टि करें और बुक करें” फिर चुनें।',
    conflict: 'इस अनुरोध का इस्तेमाल नहीं हो सका। अपनी जानकारी पर वापस जाएँ और उसे फिर से जाँचें।',
    receipt: 'बुकिंग की पुष्टि हो गई', token: 'आपका टोकन', date: 'बुकिंग की तारीख', print: 'पुष्टि प्रिंट करें',
    busy: 'कृपया प्रतीक्षा करें…', notFound: 'पृष्ठ नहीं मिला',
  },
}

export function formatBookingDate(value, language) {
  return new Intl.DateTimeFormat(locales[language], {
    dateStyle: 'long', timeZone: 'Asia/Kolkata',
  }).format(typeof value === 'string' ? new Date(value + 'T00:00:00Z') : value)
}
