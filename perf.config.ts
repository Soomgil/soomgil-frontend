import base from './playwright.config'; export default {...base, reporter:'list',projects:[{name:'edge',use:{channel:'msedge',video:'off'}}]}
