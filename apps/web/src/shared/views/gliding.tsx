import { Component, type ReactNode, type RefCallback } from 'react';
import { glide, placesIn, type Places } from '@/shared/lib/motion';

type Props = {
  order: string;
  children: (bind: RefCallback<HTMLElement>) => ReactNode;
};

export class Gliding extends Component<Props> {
  private container: HTMLElement | null = null;
  private readonly bind = (element: HTMLElement | null) => {
    this.container = element;
  };
  override getSnapshotBeforeUpdate(previous: Props) {
    return previous.order === this.props.order
      ? null
      : placesIn(this.container);
  }
  override componentDidUpdate(
    _previous: Props,
    _state: unknown,
    before: Places | null,
  ) {
    glide(this.container, before);
  }
  override render() {
    return this.props.children(this.bind);
  }
}
