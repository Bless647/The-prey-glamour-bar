// Built-in prices and pictures.
// The site uses these if Firebase cannot be reached in time, and the admin page uses them
// the first time each section is opened, before anything has been saved to Firebase.
export const DEFAULT_SITE = {
  gallery: [
    {
      src: "french.jpg",
      pressOn: true,
      length: "short",
      price: 150,
      title: "Short French tips",
      description: "Short · French tip with a black edge and a little animal print. Clean everyday look.",
    },
    {
      src: "pink-gold.jpg",
      pressOn: true,
      length: "medium",
      price: 180,
      title: "Medium pink and gold",
      description: "Medium · Soft pink with white tips, gold details, a floral accent and a small gold cross.",
    },
    {
      src: "abstract.jpg",
      pressOn: true,
      length: "medium",
      price: 200,
      title: "Medium pink abstract",
      description: "Medium · Bold pink with black and white abstract marks. A statement set.",
    },
    {
      src: "floral.jpg",
      pressOn: true,
      length: "medium",
      price: 180,
      title: "Medium floral",
      description: "Medium · Nude base with soft pink flowers and white tips.",
    },
    {
      src: "toes.jpg",
      pressOn: true,
      price: 80,
      title: "Burgundy toe press-ons",
      description: "Toe press-ons · Deep burgundy. Simple and polished.",
    },
    {
      src: "burgundy.jpg",
      pressOn: true,
      length: "medium",
      price: 100,
      title: "Medium burgundy",
      description: "Medium · Solid deep burgundy. Glossy classic finish.",
    },
  ],
  services: {
    cards: [
      {
        title: "Manicure",
        image: "french.jpg",
        bookable: true,
        note: "",
        rows: [
          { label: "Short", price: 150 },
          { label: "Medium", price: 250 },
          { label: "Long", price: 350 },
        ],
      },
      {
        title: "Pedicure & Buff and Shine",
        image: "toes.jpg",
        bookable: true,
        note: "",
        rows: [
          { label: "Plain", price: 80 },
          { label: "Simple", price: 100 },
          { label: "Dramatic", price: 130 },
        ],
      },
      {
        title: "Nail Art (per nail)",
        image: "floral.jpg",
        bookable: false,
        note: "Short = 0–2 mm · Medium = 3–5 · Long = 6–9 mm",
        rows: [
          { label: "2D", price: 5 },
          { label: "3D", price: 10 },
          { label: "Charms & Accessories", price: 7 },
          { label: "Chrome", price: 10 },
          { label: "Red Bottoms & Ombré", price: 15 },
        ],
      },
    ],
  },
  pressons: {
    prices: {
      Plain: { short: 80, medium: 100, long: 120, xlong: 150 },
      Simple: { short: 120, medium: 150, long: 180, xlong: 200 },
      Dramatic: { short: 150, medium: 180, long: 200, xlong: 250 },
    },
  },
  faq: [
    { question: "How do I book an appointment?", answer: "Choose a service, a date and a time on the Appointments page, then fill in your details. We confirm every booking with you personally on WhatsApp." },
    { question: "Which days are you open?", answer: "We are closed on Sundays. Choose a date and time on the Appointments page to see what is free." },
    { question: "Do you do house calls?", answer: "Yes. House calls are available. Clients are responsible for transport." },
    { question: "How do I order press-on nails?", answer: "Pick a design on the Press-Ons page and follow the order form. You can also send us a picture of your own design. The total is shown at the collection or delivery step." },
    { question: "How do I take the sizing photos?", answer: "Place a South African coin flat on a plain surface. Take one photo of your hand with the coin next to it, and one of your thumb with the coin next to it. Tap 'How to take these photos' on the order form for examples." },
    { question: "Can I describe a nail design I have in mind?", answer: "Yes. Choose Other / Custom on the Appointments page, describe what you would like, and add a picture if you have one." },
  ],
};
