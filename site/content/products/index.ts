import type { ProductPage } from '@/shared/config';
import awake from './awake';
import dispatch from './dispatch';
import localixLoop from './localix-loop';
import tokendoctor from './tokendoctor';

// The plugins with a page of their own, in the order of the landing's row.
const products: ProductPage[] = [tokendoctor, awake, localixLoop, dispatch];

export default products;
