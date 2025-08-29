const suits = ['H', 'D', 'S', 'K'];
const ranks = [1,2,3,4,5,6,7,8,9,10,11,12,13];
const deckCount = 2;

let deck = [];
let columns = Array(10).fill(0).map(() => []);
let stockIndex = 54;
let history = [];
let completedPiles = [];

let selectedCards = [];
let shiftedCards = Array(10).fill(null);
let draggedCards = [];
let sourceColIndex = -1;

// =======================
// デッキ生成・シャッフル・初期配布
// =======================
function createDeck() {
  const d = [];
  for(let i=0;i<deckCount;i++){
    for(let s of suits){
      for(let r of ranks){
        d.push({ suit: s, rank: r, faceUp: false });
      }
    }
  }
  return d;
}

function shuffle(array) {
  for(let i=array.length-1;i>0;i--){
    const j=Math.floor(Math.random()*(i+1));
    [array[i],array[j]]=[array[j],array[i]];
  }
}

function dealInitialCards() {
  deck=createDeck();
  shuffle(deck);
  columns=Array(10).fill(0).map(()=>[]);
  stockIndex=54;

  for(let i=0;i<54;i++){
    let colIdx=i%10;
    columns[colIdx].push(deck[i]);
  }

  for(let col of columns){
    if(col.length>0) col[col.length-1].faceUp=true;
  }
}

// =======================
// カード描画関連
// =======================
function getCardImage(card){
  return `img/images/${card.rank}${card.suit}.png`;
}

function createCardElement(card, idx, colIndex){
  const img=document.createElement('img');
  img.classList.add('card');
  img.dataset.suit=card.suit;
  img.dataset.rank=card.rank;
  img.dataset.index=idx;
  img.dataset.col=colIndex;
  img.src=card.faceUp?getCardImage(card):'img/images/back.png';
  img.style.position='absolute';

  if(card.faceUp){
    img.draggable=true;
    img.ondragstart=handleDragStart;
    img.onclick=(e)=>handleClick(e,colIndex,idx);
    img.ondblclick=(e)=>handleDoubleClick(e,colIndex,idx);
  }else{
    img.draggable=false;
  }
  return img;
}

// =======================
// ドラッグ関連
// =======================
function handleDragStart(e){
  const cardIndex = Number(e.target.dataset.index);
  sourceColIndex = Number(e.target.dataset.col);
  const col = columns[sourceColIndex];
  const movingCards = col.slice(cardIndex);

  // 連番かつ同スートか判定
  if(!isSameSuitSequence(movingCards)){
    draggedCards = []; // 連番じゃなければ動かせない
  } else {
    draggedCards = movingCards;
  }
}

function isSameSuitSequence(cards){
  if(cards.length === 0) return false;
  for(let i=0;i<cards.length-1;i++){
    if(!cards[i].faceUp) return false;
    if(cards[i].rank !== cards[i+1].rank+1) return false;
    if(cards[i].suit !== cards[i+1].suit) return false;
  }
  return true;
}

function handleDrop(e, targetColIndex){
  e.preventDefault();
  if(draggedCards.length === 0) return;
  const fromColIndex = sourceColIndex;
  const fromCol = columns[fromColIndex];
  const targetCol = columns[targetColIndex];

  // 移動先が空でなければトップカードチェック
  if(targetCol.length>0){
    const topCard = targetCol[targetCol.length-1];
    if(topCard.rank !== draggedCards[0].rank+1) return; // 連番じゃないと置けない
  }

  // 移動
  const movedCards = fromCol.splice(fromCol.length - draggedCards.length, draggedCards.length);
  targetCol.push(...movedCards);

  // Undo用記録
  const actions = [];
  if(fromCol.length>0){
    const lastCard = fromCol[fromCol.length-1];
    if(!lastCard.faceUp){
      actions.push({type:'flip', col:fromColIndex, index:fromCol.length-1, wasFaceUp:lastCard.faceUp});
      lastCard.faceUp=true;
    }
  }
  actions.push({type:'move', from:fromColIndex, to:targetColIndex, cards:movedCards.map(c=>({...c}))});
  history.push(actions.length===1 ? actions[0] : {type:'compound', actions});

  // 選択・ドラッグ状態リセット
  selectedCards = [];
  shiftedCards.fill(null);
  draggedCards = [];
  sourceColIndex = -1;

  renderColumns();
  renderStockPile();
  checkCompleteSet(targetColIndex);
}

// =======================
// クリック・ダブルクリック
// =======================

function handleClick(e, colIndex, cardIndex) {
  // すでにカードが選択されている場合
  if (selectedCards.length > 0) {
    if (selectedCards[0].colIndex === colIndex) {
      // 同じ列をクリックした場合 → 選択解除や通常処理
      toggleSelectCard(colIndex, cardIndex, false);
      return;
    }

    // 違う列をクリックした場合
    const fromColIndex = selectedCards[0].colIndex;
    const fromCol = columns[fromColIndex];
    const targetCol = columns[colIndex];
    const movingCards = selectedCards.map(sel => fromCol[sel.cardIndex]);

    // 移動できるか確認
    let canMove = false;
    if (isValidSequence(movingCards)) {
      if (targetCol.length === 0 || targetCol[targetCol.length - 1].rank === movingCards[0].rank + 1) {
        canMove = true;
      }
    }

    if (canMove) {
      // 移動処理
      handleColumnClick(colIndex);
    } else {
      // 移動できない → 選択ルール通りに選択
      toggleSelectCard(colIndex, colIndex, false);
    }
    return;
  }

  // まだ何も選択されていない場合 → その列の一番下を選択
  toggleSelectCard(colIndex, colIndex, false);
}
// =======================
// カード選択処理
// =======================
function toggleSelectCard(colIndex, cardIndex, isDouble){
  const col = columns[colIndex];
  if(!col || col.length===0) return;

  let bottomIndex = col.length - 1;
  while(bottomIndex >= 0 && !col[bottomIndex].faceUp) bottomIndex--;

  if(bottomIndex < 0) return;

  if(selectedCards.length === 0 || selectedCards[0].colIndex !== colIndex){
    // 連番の開始位置を探す
    let startIndex = bottomIndex;
    for(let i = bottomIndex - 1; i >= 0; i--){
      const cur = col[i];
      const next = col[i + 1];
      if(cur.faceUp && cur.rank === next.rank + 1 && cur.suit === next.suit){
        startIndex = i;
      } else break;
    }
    selectedCards = [];
    for(let i = startIndex; i <= bottomIndex; i++){
      selectedCards.push({colIndex, cardIndex: i});
    }
    // 下にずらす
    if(bottomIndex < col.length - 1) shiftedCards[colIndex] = bottomIndex;
    else shiftedCards[colIndex] = null;
  } else {
    if(!isDouble){
      // 選択範囲外クリックで少しずらす
      if(cardIndex < selectedCards[0].cardIndex || cardIndex > selectedCards[selectedCards.length - 1].cardIndex){
        shiftedCards = Array(10).fill(null);
        shiftedCards[colIndex] = cardIndex;
        selectedCards = [];
      } else {
        shiftedCards[colIndex] = null;
      }
    }
  }

  renderColumns();
}

// =======================
// ダブルクリック処理
// =======================
function handleDoubleClick(e, colIndex, cardIndex){
  const col = columns[colIndex];
  if(!col || col.length === 0) return;

  // 一番下のカードのインデックスを取得
  let bottomIndex = col.length - 1;
  while(bottomIndex >= 0 && !col[bottomIndex].faceUp) bottomIndex--;

  if(bottomIndex < 0) return;

  // 連番のスタート位置を求める
  let startIndex = bottomIndex;
  for(let i = bottomIndex - 1; i >= 0; i--){
    const cur = col[i];
    const next = col[i + 1];
    if(cur.faceUp && cur.rank === next.rank + 1 && cur.suit === next.suit){
      startIndex = i;
    } else break;
  }

  // ダブルクリックしたカードが連番の途中なら、そこから選択
  if(cardIndex > startIndex) startIndex = cardIndex;

  // 選択カードを設定
  selectedCards = [];
  for(let i = startIndex; i <= bottomIndex; i++){
    if(col[i].faceUp) selectedCards.push({colIndex, cardIndex: i});
  }

  shiftedCards[colIndex] = null;

  renderColumns();

  // 移動処理は handleColumnClick に任せる
}

// =======================
// カラム描画
// =======================
function renderColumns(){
  for(let i=0;i<10;i++){
    const colDiv=document.getElementById(`col${i}`);
    colDiv.innerHTML='';
    const col=columns[i];

    if(col.length===0){
      colDiv.classList.add('empty');
      colDiv.onclick=()=>handleEmptyColumnClick(i);
    } else {
      colDiv.classList.remove('empty');
      colDiv.onclick=()=>handleColumnClick(i);
    }

    let baseOffset=24;
    let offset=baseOffset;
    if(col.length>=10) offset=Math.max(baseOffset-(col.length-10),10);

    col.forEach((card,idx)=>{
      const cardEl=createCardElement(card,idx,i);
      let topPos=idx*offset;
      if(shiftedCards[i]!==null && idx>shiftedCards[i]) topPos+=10;
      cardEl.style.top=`${topPos}px`;

      if(selectedCards.some(c=>c.colIndex===i && c.cardIndex===idx)){
        cardEl.classList.add('selected');
      }else{
        cardEl.classList.remove('selected');
      }
      colDiv.appendChild(cardEl);
    });

    colDiv.ondragover= e => e.preventDefault();
    colDiv.ondrop= e => handleDrop(e,i);
  }
}

// =======================
// 空列クリック・通常列クリック（移動用）
// =======================
function handleColumnClick(targetColIndex){
  if(selectedCards.length===0) return;
  const fromColIndex=selectedCards[0].colIndex;
  const fromCol=columns[fromColIndex];
  const targetCol=columns[targetColIndex];
  const movingCards=selectedCards.map(sel=>fromCol[sel.cardIndex]);

  if(!isValidSequence(movingCards)) return;

  if(targetCol.length>0){
    const topCard=targetCol[targetCol.length-1];
    if(topCard.rank!==movingCards[0].rank+1) return;
  }

  const actions=[];
  fromCol.splice(fromCol.length-movingCards.length,movingCards.length);
  targetCol.push(...movingCards);

  if(fromCol.length>0){
    const lastCard=fromCol[fromCol.length-1];
    if(!lastCard.faceUp){
      actions.push({type:'flip', col:fromColIndex,index:fromCol.length-1,wasFaceUp:lastCard.faceUp});
      lastCard.faceUp=true;
    }
  }

  actions.push({type:'move',from:fromColIndex,to:targetColIndex,cards:movingCards.map(c=>({...c}))});
  history.push(actions.length===1?actions[0]:{type:'compound',actions});

  selectedCards=[];
  shiftedCards.fill(null);

  renderColumns();
  renderStockPile();
  checkCompleteSet(targetColIndex);
}

function handleEmptyColumnClick(targetColIndex){
  handleColumnClick(targetColIndex);
}

// =======================
// 有効な連番（スート無視）
// =======================
function isValidSequence(cards){
  for(let i=0;i<cards.length-1;i++){
    if(!cards[i].faceUp) return false;
    if(cards[i].rank!==cards[i+1].rank+1) return false;
  }
  return true;
}

// =======================
// 山札配布
// =======================
function dealStock(){
  if(stockIndex>=deck.length){
    alert("山札がありません");
    return;
  }

  const actions=[];
  for(let i=0;i<10;i++){
    const card=deck[stockIndex];
    card.faceUp=true;
    card.justDealt=true;
    columns[i].push(card);
    stockIndex++;
  }

  actions.push({type:'deal'});
  history.push(actions.length===1?actions[0]:{type:'compound',actions});

  selectedCards=[];
  shiftedCards.fill(null);
  renderColumns();
  renderStockPile();
}

// 山札表示
function renderStockPile(){
  const stockDiv=document.getElementById('stock-pile');
  stockDiv.innerHTML='';

  const remaining=deck.length-stockIndex;
  const count=Math.min(5,Math.floor(remaining/10));

  for(let i=0;i<count;i++){
    const img=document.createElement('img');
    img.src='img/images/back.png';
    img.classList.add('stock-card');
    img.style.right=`${i*2}px`;
    img.style.top=`${i*2}px`;
    stockDiv.appendChild(img);
  }

  if(remaining<10) stockDiv.classList.add('disabled');
  else stockDiv.classList.remove('disabled');
}

// =======================
// Undo
// =======================
function undo(){
  if(history.length===0){
    alert("Undoできる操作がありません");
    return;
  }

  const last=history.pop();
  if(last.type==='compound'){
    for(let i=last.actions.length-1;i>=0;i--) applyUndo(last.actions[i]);
  } else applyUndo(last);

  selectedCards=[];
  shiftedCards.fill(null);
  renderColumns();
  renderStockPile();
  renderCompletedPiles();
}

function applyUndo(action){
  if(action.type==='move'){
    const {from,to,cards}=action;
    columns[to].splice(columns[to].length-cards.length,cards.length);
    columns[from].push(...cards);
  } else if(action.type==='flip'){
    const col=columns[action.col];
    if(col[action.index]) col[action.index].faceUp=action.wasFaceUp;
  } else if(action.type==='complete'){
    const {col,cards}=action;
    columns[col].push(...cards);
    completedPiles.pop();
  } else if(action.type==='deal'){
    for(let i=0;i<10;i++) columns[i].pop();
    stockIndex-=10;
  }
}

// =======================
// リセット
// =======================
function resetGame(){
  document.getElementById('complete-message').classList.add('hidden');
  history=[];
  selectedCards=[];
  shiftedCards.fill(null);
  completedPiles=[];
  dealInitialCards();

  renderColumns();
  stockIndex=54;
  renderStockPile();
  renderCompletedPiles();
}

// =======================
// 完成判定
// =======================
function checkCompleteSet(colIndex){
  const col=columns[colIndex];
  if(col.length<13) return;

  const last13=col.slice(-13);
  if(!isSameSuitSequence(last13)||last13[0].rank!==13) return;

  completedPiles.push(last13);
  col.splice(col.length-13,13);

  const actions=[];
  if(col.length>0){
    const lastCard=col[col.length-1];
    if(!lastCard.faceUp){
      actions.push({type:'flip',col:colIndex,index:col.length-1,wasFaceUp:lastCard.faceUp});
      lastCard.faceUp=true;
    }
  }

  actions.push({type:'complete',col:colIndex,cards:last13.map(c=>({...c}))});
  history.push(actions.length===1?actions[0]:{type:'compound',actions});

  renderColumns();
  renderCompletedPiles();

  if(completedPiles.length===8){
    document.getElementById('complete-message').classList.remove('hidden');
  }
}

// 完成置き場描画
function renderCompletedPiles(){
  const container=document.getElementById('completed-piles');
  const slots=container.getElementsByClassName('completed');

  for(let i=0;i<slots.length;i++){
    const slot=slots[i];
    slot.innerHTML='';
    const pile=completedPiles[i];
    if(pile && pile.length>0){
      const topCard=pile[pile.length-1];
      const img=document.createElement('img');
      img.src=getCardImage(topCard);
      img.classList.add('card');
      img.style.position='relative';
      slot.appendChild(img);
    }
  }
}

// =======================
// 初期化
// =======================
function init(){
  dealInitialCards();
  renderColumns();
  stockIndex=54;
  renderStockPile();
  renderCompletedPiles();

  document.getElementById('stock-pile').onclick=dealStock;
  document.getElementById('undo-button').onclick=undo;
  document.getElementById('reset-button').onclick=resetGame;
}

window.onload=init;

