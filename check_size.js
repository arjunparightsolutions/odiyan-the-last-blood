import sizeOf from 'image-size';

const file = process.argv[2];
const dimensions = sizeOf(file);

console.log(JSON.stringify({
    width: dimensions.width,
    height: dimensions.height,
    ratio: dimensions.width / dimensions.height
}));
