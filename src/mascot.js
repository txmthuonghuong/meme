import './mascot.css'

const cat = document.querySelector('.mascot')
let release

function pet() {
  clearTimeout(release)
  cat.classList.add('happy')
  release = setTimeout(() => cat.classList.remove('happy'), 1100)
}

cat.addEventListener('click', pet)

const choices = document.querySelector('#characters')
function showCharacter(name) {
  const isCat = name === 'cat'
  cat.hidden = !isCat
  document.querySelector('#muse').hidden = isCat
  choices.querySelector(isCat ? '[value=cat]' : '[value=muse]').checked = true
}
try {
  showCharacter(localStorage.getItem('meme.character'))
} catch {
  showCharacter('muse')
}
choices.onchange = ({ target }) => {
  showCharacter(target.value)
  try {
    localStorage.setItem('meme.character', target.value)
  } catch {
    // Private browsing can restrict persistent preferences.
  }
}
