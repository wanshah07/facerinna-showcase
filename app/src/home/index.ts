/* The main page of my.facerinna.com. Each import below was one inline <script> of the old index.html, and
   they run in the order the page had them. The build makes one classic script of the lot (see
   vite.home.config.ts), loaded where the first of them used to be, so nothing runs earlier or later
   than it did. */
import './home.css';
import './publications';
import './backdrop';
import './main';
import './orientation';
import './service-worker';
import './guide';
import './booth';
import './contact';
import './events';
