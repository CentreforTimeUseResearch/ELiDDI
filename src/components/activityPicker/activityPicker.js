import '../accordion/accordion';
import { TinyBase } from '../base';
import { searchActivities, hasKnownActivity } from '../../utils/activitySearch';
import { dimension } from '../../config/appConfig';
import { escapeHtml } from '../../utils/html';
import { t } from '../../i18n/i18n';
import { KeyboardGridNavigation } from './keyboardGridNavigation';
import './activityPicker.css';

const HEADING = 'heading';
const INSTRUCTION = 'instruction';
const DIMENSION_INDEX = 'dimensionindex';

// what the arrow keys walk: the popover's free-text button, Category headers
// and Activity buttons - minus any inside a collapsed Category
const NAVIGABLE_ITEMS = '[data-free-text], .accordion-trigger, .activity-button';
const ACTIVE_ITEM_CLASS = 'kbd-active';

export class ActivityPicker extends TinyBase {
  static observedAttributes = [HEADING, INSTRUCTION, DIMENSION_INDEX];

  store = super.getStore();
  content;
  mode;
  selectedActivities = [];

  input;
  popoverElement;
  activeItem = null;
  lastSearch = '';

  constructor() {
    super();
    this.extractActivities();
    this.gridNavigation = new KeyboardGridNavigation({
      updateResults: () => this.updateResults(),
      getItems: () => this.getNavigableItems(),
      setActiveItem: (item) => this.setActiveItem(item),
      activateItem: (item) => item.click(),
      clearInputDeferred: () => this.clearInputDeferred(),
      hideResults: () => this.hideResults(),
    });
  }

  extractActivities() {
    // read the attribute directly (not this[DIMENSION_INDEX]) since
    // attributeChangedCallback hasn't run yet at construction time; this
    // picker's own dimension is fixed by its dimensionindex attribute, not
    // the globally-active currentDimensionIndex
    const dimensionIndex = Number(this.getAttribute(DIMENSION_INDEX));
    const dimensionData = dimension(dimensionIndex);
    this.content = dimensionData.categories;
    this.mode = dimensionData.mode;
    this.allowFreeText = dimensionData.allow_free_text === true;
  }

  get isMulti() {
    return this.mode === 'multiple-choice';
  }

  connectedCallback() {
    super.connectedCallback();
    // once per connect, not in render() - render() runs again on every
    // panel reset, and a document listener outlives the markup
    this.listen(document, 'click', (e) => this.handleClickOutside(e));
  }

  setInputValue(activity) {
    this.chosenText = Array.isArray(activity) ? activity.join(', ') : activity || '';
    this.input.value = this.chosenText;
  }

  assignEventHandlers() {
    this.input = this.querySelector('input');
    this.popoverElement = this.querySelector('.activity-picker-popover');
    // however the list opens or closes (Escape, a click outside, a choice,
    // Done), the field says so (#506)
    this.popoverElement.addEventListener('toggle', (e) =>
      this.input.setAttribute('aria-expanded', String(e.newState === 'open'))
    );

    this.input.addEventListener('keyup', (evt) => this.gridNavigation.handleKeyUp(evt));
    this.input.addEventListener('keydown', (evt) => this.gridNavigation.handleKeyDown(evt));
    this.input.addEventListener('focus', () => this.handleInputFocus());
    // a click on a field that already has focus (it was given focus without
    // the list, or the list was closed with Escape) opens the list
    this.input.addEventListener('click', () => {
      if (!this.popoverElement.matches(':popover-open')) {
        this.showPopover();
      }
    });
  }

  // puts focus in the field; the list opens with it, as when a Respondent
  // tabs in, unless openList is false (focus moved here for them, over the
  // block they have just painted, which the list would cover)
  focusInput({ openList = true } = {}) {
    this.openListOnFocus = openList;
    this.input.focus();
    this.openListOnFocus = true;
  }

  handleClickOutside(e) {
    if (!this.popoverElement.matches(':popover-open')) return;
    const clickedInput = this.input.parentNode.contains(e.target);
    const clickedPopover = this.popoverElement.contains(e.target);
    if (!clickedInput && !clickedPopover) {
      this.hidePopover();
    }
  }

  handleInputFocus() {
    if (this.openListOnFocus !== false) {
      this.showPopover();
    }
    this.props.onFocusCallback?.();
  }

  showPopover() {
    this.popoverElement.showPopover({ source: this.input });
  }

  hidePopover() {
    this.popoverElement.hidePopover();
    this.gridNavigation.reset();
  }

  getNavigableItems() {
    return [...this.popoverElement.querySelectorAll(NAVIGABLE_ITEMS)].filter(
      (item) => !item.closest('[hidden]')
    );
  }

  // marks `item` as the combobox's active descendant (focus stays in the
  // input); null clears it
  setActiveItem(item) {
    this.activeItem?.classList.remove(ACTIVE_ITEM_CLASS);
    this.activeItem = item;
    if (!item) {
      this.input.setAttribute('aria-activedescendant', '');
      return;
    }
    if (!item.id) {
      item.id = `${this.input.id}_item${this.getNavigableItems().indexOf(item)}`;
    }
    item.classList.add(ACTIVE_ITEM_CLASS);
    item.scrollIntoView?.({ block: 'nearest' });
    this.input.setAttribute('aria-activedescendant', item.id);
  }

  // Escape in the field drops what was typed to search and shows the chosen
  // Activity again (nothing, when none is chosen), so the field never says
  // something else than the Entry holds (#425). On Firefox the input does not
  // change unless wrapped in a setTimeout - invoked by the keyboard-navigation
  // state machine on Escape
  clearInputDeferred() {
    setTimeout(() => {
      this.input.value = this.chosenText ?? '';
    }, 1);
  }

  updateResults() {
    const searchString = this.input.value;
    if (searchString === this.lastSearch) {
      // a key that didn't change the text (Shift, Tab...): keep the open
      // Categories and the active item
      return;
    }
    const results = searchActivities(this.content, searchString);
    this.renderAccordion(results, searchString);
  }

  onActivitySelect(activity) {
    if (!activity) {
      console.log('problem with button to set label');
      return;
    }

    this.props.onSetActivityOnSelectedEntry(activity);
    this.hidePopover();
  }

  // multi-choice only: called on every toggle, popover stays open
  onActivityToggle(activity, isSelected) {
    if (isSelected) {
      this.selectedActivities = [...this.selectedActivities, activity];
    } else {
      this.selectedActivities = this.selectedActivities.filter((name) => name !== activity);
    }
    this.setInputValue(this.selectedActivities);
    this.props.onSetActivitiesOnSelectedEntry([...this.selectedActivities]);
  }

  // called by DetailsPanel when opening the panel for an existing multi-choice
  // entry, so the picker shows the previously-selected activities as pressed
  setSelectedActivities(activities) {
    this.selectedActivities = [...(activities || [])];
    this.renderAccordion(this.content);
  }

  accordionProps() {
    return { multi: this.isMulti, selected: this.selectedActivities };
  }

  doneButtonHtml() {
    return this.isMulti
      ? `<button type="button" class="btn activity-picker-done-btn" data-done>${t('activityPicker.done')}</button>`
      : '';
  }

  assignDoneButtonHandler() {
    this.popoverElement
      .querySelector('[data-done]')
      ?.addEventListener('click', () => this.hidePopover());
  }

  freeTextOptionHtml(searchString = '') {
    const trimmed = searchString.trim();
    if (!this.allowFreeText || !trimmed || hasKnownActivity(this.content, trimmed)) {
      return '';
    }
    const safeText = escapeHtml(trimmed);
    return `<button type="button" class="btn activity-picker-freetext-btn" data-free-text="${safeText}">${t('activityPicker.useFreeText', { text: safeText })}</button>`;
  }

  assignFreeTextHandler() {
    this.popoverElement.querySelector('[data-free-text]')?.addEventListener('click', (e) => {
      this.onActivitySelect(e.currentTarget.dataset.freeText);
    });
  }

  renderAccordion(results, searchString = '') {
    // replaces the accordion render() built, and any earlier search results
    this.releaseOwnedProps();
    this.lastSearch = searchString;
    this.gridNavigation.reset();
    this.popoverElement.innerHTML = `${this.freeTextOptionHtml(searchString)}<el-accordion ${this.setProps({ content: results, activitySelect: this.onActivitySelect, activityToggle: (activity, isSelected) => this.onActivityToggle(activity, isSelected), ...this.accordionProps() })}></el-accordion>${this.doneButtonHtml()}`;
    this.assignDoneButtonHandler();
    this.assignFreeTextHandler();
  }

  attributeChangedCallback(name, oldValue, newValue) {
    if (this[name] !== newValue) {
      this[name] = newValue;
    }
  }

  render() {
    this.innerHTML = `
        <label class="el-label el-label--l" for="activity-input_${this[DIMENSION_INDEX]}">
          ${escapeHtml(this[HEADING])}
        </label>
        <div class="combobox-wrapper">
            <div class="combobox-input-wrapper">
                <input
                    type="text"
                    role="combobox"
                    aria-haspopup="dialog"
                    aria-expanded="false"
                    aria-autocomplete="list"
                    aria-controls="activity-picker-popover_${this[DIMENSION_INDEX]}"
                    id="activity-input_${this[DIMENSION_INDEX]}"
                    value=""
                >
                 <span class="instruction"> ${escapeHtml(this[INSTRUCTION])} </span>
                <div id="activity-picker-popover_${this[DIMENSION_INDEX]}" popover="manual" role="dialog" aria-label="${escapeHtml(this[HEADING])}" class="activity-picker-popover">
                  <el-accordion dimensionindex=${this[DIMENSION_INDEX]} ${this.setProps({ content: this.content, activitySelect: this.onActivitySelect, activityToggle: (activity, isSelected) => this.onActivityToggle(activity, isSelected), ...this.accordionProps() })}></el-accordion>
                  ${this.doneButtonHtml()}
                </div>
            </div>
        </div>
        `;
    this.assignEventHandlers();
    this.assignDoneButtonHandler();
  }
}

customElements.define('el-activity-picker', ActivityPicker);
