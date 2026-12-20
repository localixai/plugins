import type { ProductPage } from '@/shared/config';
import awake from './awake';
import demoAnything from './demo-anything';
import dispatch from './dispatch';
import localixLoop from './localix-loop';
import testAnything from './test-anything';
import tokendoctor from './tokendoctor';

// The plugins with a page of their own, in the order of the landing's row.
const products: ProductPage[] = [tokendoctor, dispatch, testAnything, demoAnything, localixLoop, awake];

export default products;
