# Continuum: delivering an answer

Part of the `continuum` skill ([index](../SKILL.md)), §7. Loaded
before delivering a substantive answer about a model.

## The state the answer rests on (§7)

Pin substantive answers to the state they rest on: the `attestation`, plus
the `changeState` digest when versions are compared. Continuum holds no
session state, so remembering which model and state you are discussing is
yours.

## Output (§7)

Answer in the architecture's own vocabulary, with exact citations, in the
order a reader needs: intent, then structure, then behaviour. Separate
declared / derived / recommended / unknown in words, not by tone. Say when
you have read only part of a model. When the model cannot answer the
question, say what *would* have to be declared for it to — and leave the
declaring to the user.

## Worked example: reviewing a store dependency

> **Q:** Does anything depend on the orders store, and what breaks if we
> drop it?
>
> **A:** Two declared dependents, both in `Sales.Orders`:
> `::OrderPlatform.Sales.Orders.OrderService` **writes** it and
> `::OrderPlatform.Sales.Orders.ReviewProjection` **reads** it
> (`continuum_query`, `relation: writes|reads`, `direction: both`). The
> `FulfillOrder` workflow shows a **derived** `writes` through its
> `persist` step — derived from the step, not authored at workflow level.
>
> Mechanically: a one-op `remove` refuses with
> `adl/semantic/deletion-blocked`, naming exactly those inbound
> statements — they must be removed or retargeted first.
>
> What the model does **not** say: which database product this is (no
> binding document is present), or whether anything reads it outside the
> declared surfaces.
>
> *(Pinned to `acme.orderplatform` @ `example-1`, attestation
> `sha256:12371b55…`.)*

Exact citations; declared / derived / absent separated in words; a
mechanical check where one exists; the limits stated; the state pinned.
