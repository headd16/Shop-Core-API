import { Body, Controller, Delete, Get, Param, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Public } from '../../common/decorators/public.decorator';
import { AuthUser } from '../../common/interfaces/auth-user.interface';
import { CreateReviewDto } from './dto/create-review.dto';
import { UpdateReviewDto } from './dto/update-review.dto';
import { ReviewsService } from './reviews.service';

@ApiTags('Reviews')
@Controller()
export class ReviewsController {
  constructor(private readonly reviewsService: ReviewsService) {}

  @Public()
  @Get('products/:productId/reviews')
  list(@Param('productId') productId: string) {
    return this.reviewsService.listForProduct(productId);
  }

  @ApiBearerAuth()
  @Post('products/:productId/reviews')
  create(
    @Param('productId') productId: string,
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateReviewDto
  ) {
    return this.reviewsService.create(productId, user.id, dto);
  }

  @ApiBearerAuth()
  @Patch('reviews/:reviewId')
  update(
    @Param('reviewId') reviewId: string,
    @CurrentUser() user: AuthUser,
    @Body() dto: UpdateReviewDto
  ) {
    return this.reviewsService.update(reviewId, user.id, dto);
  }

  @ApiBearerAuth()
  @Delete('reviews/:reviewId')
  delete(@Param('reviewId') reviewId: string, @CurrentUser() user: AuthUser) {
    return this.reviewsService.delete(reviewId, user.id);
  }
}
