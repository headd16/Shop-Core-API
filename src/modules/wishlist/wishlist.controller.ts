import { Controller, Delete, Get, Param, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { AuthUser } from '../../common/interfaces/auth-user.interface';
import { WishlistService } from './wishlist.service';

@ApiTags('Wishlist')
@ApiBearerAuth()
@Controller()
export class WishlistController {
  constructor(private readonly wishlistService: WishlistService) {}

  @Get('wishlist')
  list(@CurrentUser() user: AuthUser) {
    return this.wishlistService.list(user.id);
  }

  @Post('wishlist/:productId')
  add(@CurrentUser() user: AuthUser, @Param('productId') productId: string) {
    return this.wishlistService.add(user.id, productId);
  }

  @Delete('wishlist/:productId')
  remove(@CurrentUser() user: AuthUser, @Param('productId') productId: string) {
    return this.wishlistService.remove(user.id, productId);
  }

  @Get('recently-viewed')
  recentlyViewed(@CurrentUser() user: AuthUser) {
    return this.wishlistService.listRecentlyViewed(user.id);
  }

  @Post('recently-viewed/:productId')
  recordView(@CurrentUser() user: AuthUser, @Param('productId') productId: string) {
    return this.wishlistService.recordRecentlyViewed(user.id, productId);
  }
}
