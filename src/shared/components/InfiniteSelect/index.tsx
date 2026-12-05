import { type KeyboardEvent, useCallback, useId, useState } from "react";
import { Spinner } from "react-bootstrap";

import useListenOutsideClicks from "@/shared/hooks/useListenOutsideClicks";
import type { SelectOptionProps, SelectProps } from "./index.types";

const optionIdOf = (listId: string, index: number) =>
  `${listId}-option-${index}`;

// Open or closed, and the option the arrows point at
const useListState = () => {
  const [isOpen, setIsOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const close = useCallback(() => {
    setIsOpen(false);
    setActive(-1);
  }, []);
  const open = useCallback(() => setIsOpen(true), []);
  return { isOpen, open, close, active, setActive };
};

type ListState = ReturnType<typeof useListState>;

// Arrows move, Enter chooses, Escape closes (WAI-ARIA combobox, FRS-18)
const keyHandlerOf =
  <ValueType,>(
    list: ListState,
    options: SelectOptionProps<ValueType>[],
    choose: (option: SelectOptionProps<ValueType>) => void,
  ) =>
  (event: KeyboardEvent<HTMLInputElement>) => {
    const pointed = options[list.active];
    if (event.key === "ArrowDown") {
      event.preventDefault();
      list.open();
      list.setActive(Math.min(list.active + 1, options.length - 1));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      list.setActive(Math.max(list.active - 1, 0));
    } else if (event.key === "Enter" && list.isOpen && pointed) {
      // Chooses the option instead of submitting the form
      event.preventDefault();
      choose(pointed);
    } else if (event.key === "Escape" && list.isOpen) {
      event.preventDefault();
      list.close();
    }
  };

interface OptionsListProps<ValueType> {
  listId: string;
  label: string;
  options: SelectOptionProps<ValueType>[];
  active: number;
  setActive: (index: number) => void;
  choose: (option: SelectOptionProps<ValueType>) => void;
  isFetchingOptions?: boolean;
  optionsError?: string;
  lastOptionRef?: (node: Element | null) => void;
}

// The loading, the failure of a page (FRS-19) or the absence of options
const ListStatus = ({
  isFetching,
  error,
  isEmpty,
}: {
  isFetching?: boolean;
  error?: string;
  isEmpty: boolean;
}) => {
  if (isFetching) return <Spinner animation="border" role="status" />;
  if (error) {
    return (
      <div className="py-2 small text-danger" role="alert">
        {error}
      </div>
    );
  }
  if (!isEmpty) return null;
  return (
    <div className="py-2">
      <span className="font-normal block truncate text-sm text-text-tertiary">
        No options available
      </span>
    </div>
  );
};

const OptionsList = <ValueType,>(props: OptionsListProps<ValueType>) => {
  const { listId, options, active } = props;
  return (
    <div
      className="dropdown-menu w-100 overflow-auto d-flex flex-column p-1"
      style={{ maxHeight: "200px" }}
    >
      <div id={listId} role="listbox" aria-label={props.label}>
        {options.map((option, index) => (
          <div
            key={String(option.value)}
            id={optionIdOf(listId, index)}
            role="option"
            // Focus stays in the field (aria-activedescendant)
            tabIndex={-1}
            aria-selected={index === active}
            className={`dropdown-item p-1 rounded-0${index === active ? " active" : ""}`}
            style={{ cursor: "pointer" }}
            // Mouse down keeps the focus in the field
            onMouseDown={(event) => {
              event.preventDefault();
              props.choose(option);
            }}
            onMouseEnter={() => props.setActive(index)}
            ref={options.length - 1 === index ? props.lastOptionRef : null}
          >
            <span title={option.label} className="truncate d-block w-100">
              {option.label}
            </span>
          </div>
        ))}
      </div>
      <ListStatus
        isFetching={props.isFetchingOptions}
        error={props.optionsError}
        isEmpty={options.length === 0}
      />
    </div>
  );
};

/**
 * A choice among options loaded a page at a time. The field is a combobox
 * (FRS-18): typed in when searchable, read only otherwise; a click on it
 * opens or closes the list, a click outside closes it.
 */
export const InfiniteSelect = <ValueType,>({
  options,
  isFetchingOptions,
  optionsError,
  lastOptionRef,
  isSearchable,
  searchInput,
  selected,
  placeholder = "Select",
  handleSelect,
  setSearchInput,
  isInvalid = false,
}: SelectProps<ValueType>) => {
  const listId = useId();
  const list = useListState();
  // The field and the list are both inside: a click on the field toggles
  const { elementRef } = useListenOutsideClicks<HTMLDivElement>(list.close);

  const choose = (option: SelectOptionProps<ValueType>) => {
    handleSelect(option);
    list.close();
  };

  return (
    <div className="position-relative grow mb-3" ref={elementRef}>
      <input
        type="text"
        role="combobox"
        aria-label={placeholder}
        aria-autocomplete={isSearchable ? "list" : "none"}
        aria-expanded={list.isOpen}
        aria-controls={listId}
        aria-activedescendant={
          list.isOpen && options[list.active]
            ? optionIdOf(listId, list.active)
            : undefined
        }
        aria-invalid={isInvalid ? true : undefined}
        className={`text-start form-select${isInvalid ? " is-invalid" : ""}`}
        readOnly={!isSearchable}
        placeholder={placeholder}
        value={isSearchable ? (searchInput ?? "") : (selected?.label ?? "")}
        title={selected?.label}
        onClick={() => (list.isOpen ? list.close() : list.open())}
        onChange={(event) => {
          setSearchInput?.(event.target.value);
          list.setActive(-1);
          list.open();
        }}
        onKeyDown={keyHandlerOf(list, options, choose)}
      />

      {list.isOpen ? (
        <OptionsList
          listId={listId}
          label={placeholder}
          options={options}
          active={list.active}
          setActive={list.setActive}
          choose={choose}
          isFetchingOptions={isFetchingOptions}
          optionsError={optionsError}
          lastOptionRef={lastOptionRef}
        />
      ) : null}
    </div>
  );
};
