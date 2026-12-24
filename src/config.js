/*
  EVERYTHING YOU ARE LIKELY TO CHANGE IS IN THIS FILE.
  Save it and refresh the browser to see the result.
*/

export const NAMES = { him: 'Shoaib', her: 'Zahra' };

export const TEXT = {
  question: 'Will you be my girlfriend, Zahra? 🥺❤️',
  yes: 'YES',
  no: 'NO',
  // One message per click on NO, in this order.
  noMessages: [
    'Are you sure? 🥺',
    'Think again 😭',
    'Please Zahra ❤️',
    'Give me a chance 🥹',
    'You know you want to say yes 😂',
  ],
  finalTitle: 'FOREVER STARTS NOW ❤️',
  finalNames: 'Shoaib & Zahra',
  finalLine: 'One beautiful story. Two hearts. One beginning.',
};

/*
  THE PICTURES ON THE WALLS.
  To hang your own photos: put them in public/assets/images and either keep
  these file names, or change "file" below. Any shape works; the frame
  resizes itself around the photo.
*/
export const ARTWORK = [
  { file: 'art-1.jpg', title: 'The Two of Us', place: 'feature' },
  { file: 'art-2.jpg', title: 'Two Moons', place: 'left-1' },
  { file: 'art-4.jpg', title: 'Where Our Paths Cross', place: 'left-2' },
  { file: 'art-3.jpg', title: 'Growing Together', place: 'left-3' },
  { file: 'art-7.jpg', title: 'In Your Orbit', place: 'right-1' },
  { file: 'art-6.jpg', title: 'Side by Side', place: 'right-2' },
  { file: 'art-5.jpg', title: 'Study in Rose', place: 'right-3' },
  { file: 'art-8.jpg', title: 'Every Sky, With You', place: 'back' },
];

// Heights in metres. Shoaib is 7% taller than Zahra.
export const HEIGHT = { shoaib: 1.82, zahra: 1.7 };

// Character colours.
export const LOOK = {
  shoaib: { skin: '#ecc8ae', hair: '#2a1c16', brow: '#2a1c16', cloth_trousers: '#6484ad', cloth_shoes: '#f3f1ec' },
  zahra: { skin: '#f3d0b8', hair: '#3a2119', brow: '#3a2119', cloth_dress: '#d58f98', cloth_shoes: '#f4ece6' },
};

/*
  THE BUTTON THAT APPEARS AFTER SHE PRESSES YES.
  number: your WhatsApp number with country code, digits only.
  Leave it empty ('') and she picks your chat herself, so no number is public.
*/
export const TELL = {
  number: '2520702184369',
  button: 'Tell Shoaib ❤️',
  message: 'I said YES! ❤️',
};
