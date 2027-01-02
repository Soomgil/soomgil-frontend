import { validQuiz, type Quiz } from './travelQuiz'

const guestKey='soomgil.travel.v5.pending'
export function readGuestQuiz():Quiz|undefined {
  try {
    const stored=JSON.parse(sessionStorage.getItem(guestKey)??'null')
    if(validQuiz(stored))return stored
  } catch { /* 저장소가 차단되어도 검사는 가능하다. */ }
}

export function storeGuestQuiz(quiz?: Quiz) {
  try {
    if (quiz) sessionStorage.setItem(guestKey, JSON.stringify(quiz))
    else sessionStorage.removeItem(guestKey)
  } catch { /* Storage may be disabled. */ }
}
